#!/usr/bin/env python3
"""Sync an offline-first review feed and market packs using read-only GETs.

Only this repository's data/ outputs are written. --refresh explicitly permits
GET requests; --offline/--no-fetch never load API credentials. Original account
archives, audit research, Google Docs, publishing and schedulers are untouched.
"""
from __future__ import annotations

import argparse
import copy
import gzip
import hashlib
import importlib.util
import json
import re
import sys
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BJ = timezone(timedelta(hours=8))
ALGO_ORDER_FIELDS = (
    "algoId", "instId", "ordType", "side", "state", "sz", "closeFraction",
    "tpTriggerPx", "tpOrdPx", "slTriggerPx", "slOrdPx", "cTime", "uTime", "triggerTime",
)
ROOT = Path(__file__).resolve().parents[1]
MINUTE = 60_000
DAY = 86_400_000
FACT_EVENT_FIELDS = {"id", "kind", "executionTime", "executionTimeMs", "price", "quantity", "fees", "grossPnl", "fillBillIds", "source"}
USER_FIELDS = {
    "entryModel", "entryLocation", "poiTouches", "logicNotes", "reviewModel", "confirmationMode", "required", "orderType",
    "planTiming", "plannedEntry", "minRR", "planNotes", "slType", "riskEvidenceNote", "quality", "qualityBasis", "qualityPending",
    "questions", "mistake", "cause", "didWell", "nextAction", "psychology", "exitReasons", "positionRemainder", "managementNotes",
    "thesis", "adherence", "shouldTake", "biasTF", "poiTF", "executionTF", "sameDisplacement", "oppositeDisplacement",
    "displacementTF", "breakLevel", "closeConfirmation", "htfBias", "poi", "sweep", "displacement", "structure", "trigger", "invalidation", "reviewState",
}


def read(path, default=None):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else copy.deepcopy(default)


def write(path, value, *, compact=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":") if compact else None, indent=None if compact else 2) + "\n"
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(raw, encoding="utf-8")
    tmp.replace(path)


def module_at(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def ms(fill):
    return int(fill.get("fillTime") or fill["ts"])


def utc(value):
    return datetime.fromtimestamp(value / 1000, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def bj_time(value):
    return datetime.fromtimestamp(value / 1000, BJ).strftime("%Y-%m-%d %H:%M:%S")


def _int_or_none(value):
    try:
        text = str(value or "").strip()
        return int(text) if text else None
    except ValueError:
        return None


def parse_ms(value):
    return int(datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp() * 1000)


def recently_queried(value, now=None):
    try:
        age = (now if now is not None else int(time.time() * 1000)) - parse_ms(value)
        return 0 <= age < 15 * MINUTE
    except (ValueError, TypeError, AttributeError):
        return False


def resolve_metadata(existing, cached, instruments, fetch=None):
    """Fetch missing public instrument specs without reinterpreting old specs."""
    resolved = {row["instId"]: row for row in existing}
    stored = {row["instId"]: row for row in cached}
    conflicts, errors, fetched = [], [], []
    for instrument, row in stored.items():
        if instrument in resolved and any(resolved[instrument].get(k) != row.get(k) for k in ("ctVal", "ctMult", "ctType", "lotSz")):
            conflicts.append({"instrument": instrument, "retainedStudy": resolved[instrument], "cachedSnapshot": row, "note": "Historical spec changes require dated evidence; not silently replaced."})
        else:
            resolved.setdefault(instrument, row)
    for instrument in sorted(set(instruments) - set(resolved)):
        if fetch is None:
            continue
        try:
            data, source = fetch("/api/v5/public/instruments", {"instType": "SWAP", "instId": instrument})
            exact = [row for row in data if row.get("instId") == instrument]
            multipliers = [Decimal(str(exact[0].get(k) or "0")) for k in ("ctVal", "ctMult")] if len(exact) == 1 else []
            if len(exact) != 1 or any(not value.is_finite() or value <= 0 for value in multipliers):
                raise ValueError("instrument_metadata_identity_or_multiplier_invalid")
            resolved[instrument] = stored[instrument] = exact[0]
            fetched.append({"instrument": instrument, "source": source})
        except Exception as exc:
            errors.append({"instrument": instrument, "errorType": type(exc).__name__, "status": "contract_metadata_unknown"})
    return resolved, list(stored.values()), {"fetched": fetched, "conflicts": conflicts, "errors": errors, "missing": sorted(set(instruments) - set(resolved))}


def merge_fills(archives):
    """Keep the first known fact on conflict; retain both sources for review."""
    unique, conflicts = {}, []
    for source, rows in archives:
        for row in rows:
            key = str(row.get("billId") or "")
            if not key:
                raise ValueError("Every fill must have a stable billId")
            if key in unique and unique[key][1] != row:
                conflicts.append({"billId": key, "retainedSource": unique[key][0], "incomingSource": source,
                                  "retained": unique[key][1], "incoming": row})
            else:
                unique.setdefault(key, (source, row))
    return sorted((v[1] for v in unique.values()), key=lambda f: (ms(f), str(f["billId"]))), conflicts


def merge_algo_orders(existing, incoming_rows, observed_at_utc):
    """Freeze first-seen TP/SL snapshots per algoId and append later revisions."""
    out = copy.deepcopy(existing) if isinstance(existing, dict) else {}
    for raw in incoming_rows or []:
        algo_id = str(raw.get("algoId") or "").strip()
        if not algo_id:
            continue
        row = {k: ("" if raw.get(k) is None else str(raw.get(k))) for k in ALGO_ORDER_FIELDS}
        c_ms = _int_or_none(row.get("cTime"))
        u_ms = _int_or_none(row.get("uTime"))
        trig_ms = _int_or_none(row.get("triggerTime"))
        tp, sl, sz, state = row["tpTriggerPx"], row["slTriggerPx"], row["sz"], row["state"]
        if algo_id not in out:
            out[algo_id] = {
                "algoId": algo_id,
                "instId": row["instId"],
                "ordType": row["ordType"],
                "side": row["side"],
                "cTimeMs": c_ms,
                "row": row,
                "firstSeen": {
                    "tpTriggerPx": tp,
                    "slTriggerPx": sl,
                    "sz": sz,
                    "state": state,
                    "cTimeMs": c_ms,
                    "uTimeMs": u_ms,
                    "observedAtUtc": observed_at_utc,
                    "modifiedBeforeFirstSeen": bool(state == "live" and c_ms and u_ms and u_ms > c_ms),
                },
                "revisions": [{
                    "tpTriggerPx": tp,
                    "slTriggerPx": sl,
                    "sz": sz,
                    "state": state,
                    "uTimeMs": u_ms,
                    "observedAtUtc": observed_at_utc,
                }],
                "latest": {
                    "tpTriggerPx": tp,
                    "slTriggerPx": sl,
                    "sz": sz,
                    "state": state,
                    "uTimeMs": u_ms,
                    "triggerTimeMs": trig_ms,
                    "observedAtUtc": observed_at_utc,
                },
            }
        else:
            entry = out[algo_id]
            entry["row"] = row
            if not entry.get("cTimeMs") and c_ms:
                entry["cTimeMs"] = c_ms
            revs = entry.setdefault("revisions", [])
            prev = revs[-1] if revs else None
            if not prev or (tp, sl, sz) != (prev.get("tpTriggerPx", ""), prev.get("slTriggerPx", ""), prev.get("sz", "")):
                revs.append({
                    "tpTriggerPx": tp,
                    "slTriggerPx": sl,
                    "sz": sz,
                    "state": state,
                    "uTimeMs": u_ms,
                    "observedAtUtc": observed_at_utc,
                })
            entry["latest"] = {
                "tpTriggerPx": tp,
                "slTriggerPx": sl,
                "sz": sz,
                "state": state,
                "uTimeMs": u_ms,
                "triggerTimeMs": trig_ms,
                "observedAtUtc": observed_at_utc,
            }
    return out


def match_candidate_plan_orders(trade, algo_orders, asof):
    """Match OKX TP/SL algo orders placed during a trade's lifetime (never auto-filling plan)."""
    closing_side = "buy" if trade.get("side") == "Short" else "sell" if trade.get("side") == "Long" else None
    if not closing_side or not isinstance(algo_orders, dict):
        return []
    start = trade["entry_ms"] - MINUTE
    end = (trade.get("final_exit_ms") or asof) + MINUTE
    matched = []
    for entry in algo_orders.values():
        if entry.get("instId") != trade.get("instrument") or entry.get("side") != closing_side:
            continue
        c_ms = entry.get("cTimeMs")
        if c_ms is None or not (start <= c_ms <= end):
            continue
        first = entry.get("firstSeen") or {}
        latest = entry.get("latest") or {}
        if not any([first.get("tpTriggerPx"), first.get("slTriggerPx"), latest.get("tpTriggerPx"), latest.get("slTriggerPx")]):
            continue
        revs = entry.get("revisions") or []
        multi_rev = len(revs) > 1
        modified_before = bool(first.get("modifiedBeforeFirstSeen"))
        matched.append({
            "algoId": entry["algoId"],
            "ordType": entry.get("ordType") or "",
            "side": closing_side,
            "cTimeMs": c_ms,
            "cTime": bj_time(c_ms),
            "state": latest.get("state") or "",
            "triggerTimeMs": latest.get("triggerTimeMs"),
            "sz": first.get("sz") or latest.get("sz") or "",
            "initialTp": first.get("tpTriggerPx") or "",
            "initialSl": first.get("slTriggerPx") or "",
            "latestTp": latest.get("tpTriggerPx") or "",
            "latestSl": latest.get("slTriggerPx") or "",
            "revisions": [
                {
                    "tpTriggerPx": r.get("tpTriggerPx") or "",
                    "slTriggerPx": r.get("slTriggerPx") or "",
                    "sz": r.get("sz") or "",
                    "uTimeMs": r.get("uTimeMs"),
                }
                for r in revs
            ] if multi_rev else [],
            "modifiedBeforeFirstSeen": modified_before,
            "wasModified": bool(modified_before or multi_rev),
            "isAtEntry": abs(c_ms - trade["entry_ms"]) <= 5000,
        })
    return sorted(matched, key=lambda x: (x["cTimeMs"], x["algoId"]))


def fetch_pages(client, path, params, *, cursor="billId", max_pages=100):
    rows, pages, seen = [], [], set()
    query = dict(params)
    for _ in range(max_pages):
        data = client.get(path, params=query).get("data")
        if not isinstance(data, list):
            raise ValueError("Unexpected read-only API response")
        pages.append({"rows": len(data), "after": query.get("after")})
        rows.extend(data)
        if len(data) < int(query.get("limit", "100")):
            return rows, {"complete": True, "pages": pages, "terminalShortPage": True}
        after = str(data[-1].get(cursor) or "")
        if not after or after in seen:
            return rows, {"complete": False, "pages": pages, "reason": "pagination_cursor_not_advancing"}
        seen.add(after)
        query["after"] = after
    return rows, {"complete": False, "pages": pages, "reason": "pagination_limit"}


def funding_for_trade(trade, bills, coverage, asof):
    end = trade["final_exit_ms"] if trade["closed"] else asof
    matched, unknown_time = [], []
    for bill in bills:
        if bill.get("instId") != trade["instrument"]:
            continue
        try:
            timestamp = int(bill["ts"])
        except (ValueError, TypeError, KeyError):
            unknown_time.append(bill)
            continue
        if trade["entry_ms"] <= timestamp <= end:
            matched.append(bill)
    unique, duplicate_conflicts = {}, []
    for bill in matched:
        key = str(bill.get("billId") or "")
        if key in unique and unique[key] != bill:
            duplicate_conflicts.append(key)
        else:
            unique.setdefault(key, bill)
    rows = list(unique.values())
    def valid_amount(value):
        try:
            return value not in (None, "") and Decimal(str(value)).is_finite()
        except Exception:
            return False
    unknown = [b for b in rows if not b.get("billId") or str(b.get("type")) != "8" or str(b.get("subType")) not in {"173", "174"} or b.get("ccy") != "USDT" or not valid_amount(b.get("pnl"))]
    boundary = any(int(b["ts"]) in {trade["entry_ms"], end} for b in rows)
    complete = bool(coverage.get("complete") and coverage.get("terminalShortPage") and coverage.get("startMs", asof + 1) <= trade["entry_ms"] and coverage.get("endMs", 0) >= end and not unknown and not unknown_time and not boundary and not duplicate_conflicts)
    # OKX explicitly documents funding fee payment in pnl. balChg is the
    # account-level balance movement and is zero for many position-level fees.
    amount = sum((Decimal(str(b["pnl"])) for b in rows if b not in unknown), Decimal(0))
    return {
        "amount": format(amount, "f") if complete and trade["closed"] else None,
        "accumulatedObservedUsdt": format(amount, "f"), "status": "verified" if complete and trade["closed"] else "open" if complete else "unknown",
        "allCostsKnown": bool(complete and trade["closed"]), "windowStartMs": trade["entry_ms"], "windowEndMs": end,
        "queryCoverage": coverage, "billIds": [str(b.get("billId")) for b in rows], "unusableBills": len(unknown), "unknownTimeBills": len(unknown_time),
        "boundaryAmbiguous": boundary, "duplicateConflicts": duplicate_conflicts, "amountField": "pnl", "balanceChangeField": "balChg",
        "documentation": "https://my.okx.com/docs-v5/en/#trading-account-rest-api-get-bills-details-last-3-months",
        "note": "Signed funding payment/income comes from bill pnl, not account-level balChg. No public rates substituted; zero requires a successful, exhausted query covering the entire closed position.",
    }


def merge_annotations(record, old):
    """Do not replace current exchange fills with subjective review fields."""
    if not old:
        return record
    if record["tradeId"] != old.get("tradeId"):
        raise ValueError("User annotation Trade ID mismatch")
    out = copy.deepcopy(record)
    previous = old.get("values", {})
    edited = set(old.get("provenance", {}).get("userEditedKeys", []))
    for key in USER_FIELDS:
        prior_source = old.get("provenance", {}).get("fieldSources", {}).get(key, {})
        if prior_source.get("source") == "google_doc_audited_exact_paragraph" and key not in edited and out["values"].get(key) not in (None, "", []):
            continue  # Refresh imported document statements; retain actual manual overrides below.
        if key in previous and (key in edited or previous[key] not in (None, "", [])):
            if out["values"].get(key) not in (None, "", []) and out["values"][key] != previous[key]:
                out["provenance"].setdefault("conflicts", []).append({"field": key, "importedDocumentValue": out["values"][key], "retainedReviewValue": previous[key]})
            out["values"][key] = copy.deepcopy(previous[key])
            if key in old.get("provenance", {}).get("fieldSources", {}):
                out["provenance"].setdefault("fieldSources", {})[key] = copy.deepcopy(old["provenance"]["fieldSources"][key])
    if (
        "quality" in edited
        and out["values"].get("quality") in (None, "")
        and "reviewState" not in edited
        and out.get("provenance", {}).get("fieldSources", {}).get("reviewState", {}).get("source") == "google_doc_audited_exact_paragraph"
    ):
        out["values"]["reviewState"] = None
    for key, evidence_key in (("initialSL", "slEvidence"), ("initialTP", "tpEvidence")):
        if key in edited or previous.get(key) not in (None, "") and previous.get(evidence_key) in {"user", "order", "before"}:
            if out["values"].get(key) not in (None, "", previous.get(key)):
                out["provenance"].setdefault("conflicts", []).append({"field": key, "archivePlan": out["values"][key], "retainedUserValue": previous.get(key)})
            out["values"][key], out["values"][evidence_key] = previous.get(key), previous.get(evidence_key)
            out["provenance"].setdefault("fieldSources", {})[key] = copy.deepcopy(old.get("provenance", {}).get("fieldSources", {}).get(key, {"source": "previous_review_feed", "status": "retained_user_statement"}))
    old_events = {e.get("id"): e for e in old.get("events", [])}
    for event in out["events"]:
        if event["id"] in old_events:
            previous_event = old_events[event["id"]]
            event_edited = set(previous_event.get("userEditedKeys", []))
            event.update({k: copy.deepcopy(v) for k, v in previous_event.items() if k not in FACT_EVENT_FIELDS and (k in event_edited or v not in (None, "", []))})
    ids = {e["id"] for e in out["events"]}
    warnings = [copy.deepcopy(e) for e in old.get("events", []) if e.get("id") not in ids and e.get("kind") in {"warning", "note", "adjust"}]
    out["events"] = warnings + out["events"]
    for key in ("userTask", "manualEvidence", "userNotes", "userEditedKeys", "auditedDocumentEvidence"):
        if key in old.get("provenance", {}):
            if key != "auditedDocumentEvidence" or not out["provenance"].get(key):
                out["provenance"][key] = copy.deepcopy(old["provenance"][key])
    for key, value in old.get("extensions", {}).items():
        if key not in {"marketFile", "marketCompression", "marketFallbackFile"}:
            out["extensions"].setdefault(key, copy.deepcopy(value))
    if old.get("targets"):
        out["targets"] = copy.deepcopy(old["targets"])
    previous_legs = {leg.get("id"): leg for leg in old.get("riskLegs", [])}
    for leg in out["riskLegs"]:
        previous_leg = previous_legs.get(leg.get("id"), {})
        for key in ("sl", "evidence", "note", "userEditedKeys"):
            if key in previous_leg and (key in previous_leg.get("userEditedKeys", []) or previous_leg[key] not in (None, "", [])):
                leg[key] = copy.deepcopy(previous_leg[key])
    if out["values"].get("entryComposition") == "single":
        for leg in out["riskLegs"]:
            leg.update(sl=out["values"].get("initialSL"), evidence=out["values"].get("slEvidence"))
    if len(out.get("targets", [])) == 1 and out["values"].get("initialTP") is not None:
        out["targets"][0].update(price=out["values"]["initialTP"], evidence=out["values"].get("tpEvidence"))
    return out


def document_evidence(raw):
    matched, pending = defaultdict(list), []
    for paragraph in (raw or {}).get("paragraphs", []):
        text = paragraph.get("text", "")
        item = {key: paragraph.get(key) for key in ("text", "startIndex", "endIndex", "tabId")}
        ids = set(re.findall(r"OKX-[A-Z0-9]+-USDT-SWAP-\d{13}", text))
        for tid in ids:
            matched[tid].append(item)
        if not ids and re.match(r"\s*\d+[｜|].*\b(?:Long|Short)\b", text):
            pending.append(item)
    return dict(matched), pending


def audited_document_fields(record, audit, latest):
    """Revalidate an already-audited join by unique complete paragraph text.

    Do not join a new trade by date, symbol, outcome or similar-looking prose.
    Document statements retain their attribution; they are not order snapshots.
    """
    doc = audit.get("doc") or {}
    if not doc:
        return record
    normalize = lambda text: re.sub(r"\s+", " ", text or "").strip()
    index = defaultdict(list)
    for paragraph in latest.get("paragraphs", []):
        index[normalize(paragraph.get("text"))].append(paragraph)
    evidence = list(doc.get("evidence", [])) + [{"text": doc.get("title", "")}]
    matches, seen = [], set()
    for old in evidence:
        text = normalize(old.get("text"))
        candidates = index[text]
        if len(text) < 25 or len(candidates) != 1:
            continue
        p = candidates[0]
        digest = hashlib.sha256(p["text"].encode()).hexdigest()
        if digest not in seen:
            matches.append({"source": "google_doc_audited_exact_paragraph", "documentId": latest.get("documentId"),
                            "auditedDocTradeId": doc.get("doc_trade_id"), "startIndex": p.get("startIndex"), "endIndex": p.get("endIndex"),
                            "sha256": digest, "evidence": p["text"], "status": "explicit_document_statement_not_order_evidence"})
            seen.add(digest)
    if not matches:
        return record
    out = copy.deepcopy(record)
    out["provenance"]["auditedDocumentEvidence"] = matches
    v = out["values"]
    def assign(key, value, proof):
        if value not in (None, "", []):
            v[key] = value
            out["provenance"].setdefault("fieldSources", {})[key] = copy.deepcopy(proof)
    reasons = [p for p in matches if re.search(r"Entry Reason|入场原因|入场逻辑|Entry Logic", p["evidence"], re.I)]
    if reasons:
        assign("thesis", "\n".join(p["evidence"] for p in reasons), reasons[0])
    management = [p for p in matches if re.match(r"\s*【[^】]*(?:持仓管理|交易管理|Trade Management|管理与心理|Management)[^】]*】", p["evidence"], re.I)]
    if management:
        assign("managementNotes", "\n".join(p["evidence"] for p in management), management[0])
    rating = doc.get("rating")
    rating_proof = next((p for p in matches if rating and rating in p["evidence"]), None)
    if rating in {"Good Win", "Good Loss", "Bad Win", "Bad Loss"} and rating_proof:
        assign("quality", rating, rating_proof)
        assign("qualityBasis", rating_proof["evidence"], rating_proof)
        assign("reviewState", "reviewed", rating_proof)
    allowed_psychology = {"害怕利润回吐", "害怕少赚", "执着原始TP", "害怕止损", "急于回本", "FOMO", "退出犹豫", "缺乏管理规则", "无明显心理干扰"}
    for proof in matches:
        for label in re.finditer(r"(?:心理(?:研究)?标签|Psychology)\s*(?:为|[:：]|】)([^。；\n]+)", proof["evidence"], re.I):
            tokens = [t.strip() for t in re.split(r"[,，、/+／]", label.group(1))]
            tags = [t for t in tokens if t in allowed_psychology]
            if tags:
                assign("psychology", tags, proof)
    labels = {"Review Model": ("reviewModel", {"HTF POI", "LTF Confirmation"}),
              "Confirmation Mode": ("confirmationMode", {"POI Touch", "LTF Confirmation"}),
              "Plan Timing": ("planTiming", {"Before Entry", "Retrospective"}),
              "Planned Entry": ("plannedEntry", None), "Planned SL": ("plannedSL", None),
              "Planned TP": ("plannedTP", None), "Planned RR": ("plannedRR", None), "Min RR": ("minRR", None)}
    for proof in matches:
        for label, (key, allowed) in labels.items():
            m = re.search(r"【" + re.escape(label) + r"】\s*([^\n；]+)", proof["evidence"], re.I)
            if not m:
                continue
            value = m.group(1).strip()
            if allowed and value in allowed:
                assign(key, value, proof)
            elif allowed is None and re.fullmatch(r"\d+(?:\.\d+)?\s*R?", value) and Decimal(value.rstrip("R").strip()) > 0:
                assign(key, value.rstrip("R").strip(), proof)
    return out


class Market:
    def __init__(self, engine, roots, writable, *, timeout=8):
        self.engine, self.roots, self.writable, self.timeout = engine, roots, writable, timeout
        self.sources = [engine.PublicMarket(path, offline=True) for path in roots]
        self.errors, self.conflicts = [], []

    def rows(self, instrument, kind="last", bar="1m"):
        merged = {}
        for source in self.sources:
            for row in source.raw(instrument, bar, kind):
                if row[0] in merged and merged[row[0]] != row:
                    self.conflicts.append({"instrument": instrument, "kind": kind, "bar": bar, "ts": row[0]})
                    continue
                merged[row[0]] = row
        return sorted(merged.values())

    def price_rows(self, instrument):
        rows = {r[0]: r for r in self.rows(instrument)}
        seconds = defaultdict(list)
        for row in self.rows(instrument, bar="1s"):
            seconds[row[0] // MINUTE * MINUTE].append(row)
        for minute, values in seconds.items():
            if len(values) == 60 and {r[0] for r in values} == set(range(minute, minute + MINUTE, 1000)):
                rows.pop(minute, None)
                rows.update({r[0]: r for r in values})
        return sorted(rows.values())

    def request(self, path, params):
        # Official public market routes only. No credentials or private headers.
        if path not in {"/api/v5/market/history-candles", "/api/v5/market/history-mark-price-candles", "/api/v5/public/instruments"}:
            raise ValueError("Unsupported public route")
        for attempt in range(2):
            try:
                url = "https://www.okx.com" + path + "?" + urlencode(params)
                req = Request(url, headers={"User-Agent": "trade-review-readonly-sync/2"})
                with urlopen(req, timeout=self.timeout) as response:
                    payload = json.load(response)
                if payload.get("code") != "0" or not isinstance(payload.get("data"), list):
                    raise ValueError("Public market response rejected")
                return payload["data"], url
            except Exception:
                if attempt:
                    raise RuntimeError("public_market_get_failed") from None

    def fetch(self, instrument, start, end, kind):
        rows = self.price_rows(instrument) if kind == "last" else self.rows(instrument, kind="mark")
        gaps = self.engine.coverage(rows, start, end)
        path = "/api/v5/market/history-candles" if kind == "last" else "/api/v5/market/history-mark-price-candles"
        limit = 300 if kind == "last" else 100
        for low, high in gaps:
            cursor = high + 1
            for _ in range(1200):
                try:
                    data, url = self.request(path, {"instId": instrument, "bar": "1m", "after": cursor, "limit": limit})
                    if not data:
                        raise ValueError("empty_history")
                    oldest = min(int(r[0]) for r in data)
                    if oldest >= cursor:
                        raise ValueError("history_not_advancing")
                    folder = self.writable / ("market" if kind == "last" else "market_mark") / instrument
                    if kind == "last":
                        folder /= "1m"
                    write(folder / f"{cursor}.json", {"instrument": instrument, "bar": "1m", "url": url, "data": data}, compact=True)
                    cursor = oldest
                    if cursor <= low:
                        break
                    time.sleep(.04)
                except Exception as exc:
                    self.errors.append({"instrument": instrument, "kind": kind, "startMs": low, "endMs": high, "errorType": type(exc).__name__, "status": "missing_market_unknown"})
                    break
        for source in self.sources:
            source._memory.pop((instrument, "1m", kind), None)


def selected(rows, start, end):
    return [r for r in rows if r[0] < end and r[0] + r[5] > start]


def market_pack(market, trade, asof, pre_roll=1440):
    start = (trade["entry_ms"] // MINUTE - pre_roll) * MINUTE
    limit = min(trade["entry_ms"] + 30 * DAY, asof)
    prices = selected(market.price_rows(trade["instrument"]), start, limit)
    marks = selected(market.rows(trade["instrument"], kind="mark"), start, limit)
    price_observed = min(limit, max(r[0] + r[5] for r in prices)) if prices else None
    mark_observed = min(limit, max(r[0] + r[5] for r in marks)) if marks else None
    # A/B use price history, C uses marks. Missing marks must never shorten B.
    # The requested horizon is explicit; missing tails remain missing, not a
    # fabricated earlier "current" asof derived from whichever cache is shorter.
    pack_end = limit
    prices, marks = selected(prices, start, pack_end), selected(marks, trade["entry_ms"], pack_end)
    gaps = {"price": market.engine.coverage(prices, start, pack_end), "mark": market.engine.coverage(marks, trade["entry_ms"], pack_end)}
    actual_end = min(trade["final_exit_ms"] or asof, asof)
    return {"schema": "trade-review-market", "version": 1, "tradeId": trade["trade_id"], "instrument": trade["instrument"], "exchange": "OKX",
            "asofMs": limit, "priceObservedThroughMs": price_observed, "markObservedThroughMs": mark_observed,
            "window": {"startMs": start, "entryMs": trade["entry_ms"], "endMs": pack_end,
                                              "actualEndMs": actual_end, "markStartMs": trade["entry_ms"], "requestedAsofMs": limit, "preRollMinutes": pre_roll},
            "priceRows": prices, "markRows": marks, "source": {"kind": "same_contract_cached_okx", "roots": [str(p) for p in market.roots], "priceType": "last", "markType": "mark"},
            "complete": {"price": not gaps["price"], "mark": not gaps["mark"],
                         "actualPrice": not market.engine.coverage(prices, trade["entry_ms"], actual_end),
                         "actualMark": not market.engine.coverage(marks, trade["entry_ms"], actual_end)}, "gaps": gaps}


def build_sync(args):
    root, study, albrooks = args.root.resolve(), args.research_root.resolve(), args.albrooks_root.resolve()
    out = root / "data/review-sync"
    engine_path = root / "scripts"
    sys.path.insert(0, str(engine_path))
    import review_market_data as engine
    builder = module_at("review_import_builder", root / "scripts/build_review_imports.py")
    cfg = read(args.plans)
    if not cfg or not cfg.get("assume_flat_at_archive_start") or not cfg.get("initial_inventory_basis"):
        raise ValueError("An explicit archive-start inventory assumption and evidence basis are required; never infer flat")
    asof = args.asof or int(time.time() * 1000) // MINUTE * MINUTE
    report = {"schema": "trade-review-sync-report", "version": 1, "asofMs": asof, "mode": "refresh" if args.refresh else "offline", "networkErrors": [], "orders": {}, "published": False, "schedulerChanged": False}
    previous_report = read(out / "report.json", {})
    if previous_report.get("mode") == "refresh":
        report["lastRefresh"] = {k: previous_report.get(k) for k in ("asofMs", "networkErrors", "marketErrors", "fundingCoverage", "orderSnapshots")}
    elif previous_report.get("lastRefresh"):
        report["lastRefresh"] = previous_report["lastRefresh"]
    client = None
    if args.refresh:
        try:
            exporter = module_at("readonly_okx_exporter", albrooks / "okx_export.py")
            client = exporter.build_client()
            client.timeout = args.timeout
        except Exception as exc:
            report["networkErrors"].append({"scope": "readonly_client", "errorType": type(exc).__name__})
    upstream = read(albrooks / "data/fills_archive.json", [])
    cached_fills = read(out / "fills_archive.json", [])
    fills, conflicts = merge_fills([("upstream_archive", upstream), ("previous_sync", cached_fills)])
    if client:
        try:
            recent, proof = fetch_pages(client, "/api/v5/trade/fills-history", {"instType": "SWAP", "begin": str(max(max(ms(f) for f in fills) - DAY, asof - 89 * DAY)), "end": str(asof), "limit": "100"})
            fills, new_conflicts = merge_fills([("retained_archive", fills), ("fresh_readonly_fills", recent)])
            conflicts.extend(new_conflicts)
            report["fillRefresh"] = proof
        except Exception as exc:
            report["networkErrors"].append({"scope": "fills", "errorType": type(exc).__name__})
    fills = [f for f in fills if ms(f) <= asof]
    write(out / "fills_archive.json", fills, compact=True)
    metadata = read(study / "instrument_metadata.json", {}).get("data", [])
    scope_start = parse_ms(cfg.get("scope_start", "2026-09-01T00:00:00Z"))
    episodes = [t for t in engine.execution_episodes(fills, assume_flat_at_start=cfg["assume_flat_at_archive_start"]) if (t["final_exit_ms"] or asof) >= scope_start]
    market_root = out / "cache"
    market = Market(engine, [study, market_root], market_root, timeout=args.timeout)
    meta, metadata_cache, metadata_report = resolve_metadata(metadata, read(out / "metadata-cache.json", {}).get("data", []),
                                                            {t["instrument"] for t in episodes}, market.request if args.refresh else None)
    report["metadata"] = metadata_report
    if metadata_report["fetched"]:
        write(out / "metadata-cache.json", {"data": metadata_cache, "fetchedAtUtc": utc(asof), "sources": metadata_report["fetched"]})
    old_audit = {t["trade_id"]: t for t in read(study / "reconciled_trades.json", [])}
    old_research = {t["trade_id"]: t for t in read(study / "preview/mfe-mae.json", {}).get("trades", [])}
    old_feed = {r["tradeId"]: r for r in read(root / "data/review-imports-v2.json", {}).get("records", [])}
    for name in ("cl", "zec"):
        fixture = read(root / f"tests/fixtures/review-v2-{name}.json")
        if fixture:
            tid = fixture["tradeId"]
            # Current persisted user review wins over the original case overlay.
            old_feed[tid] = merge_annotations(fixture, old_feed[tid]) if tid in old_feed else fixture
    bills_cache = read(out / "funding-bills.json", {"rows": [], "coverage": {"complete": False}})
    bills, funding_coverage = bills_cache["rows"], bills_cache["coverage"]
    if client and funding_coverage.get("complete") and recently_queried(funding_coverage.get("queriedAtUtc")):
        report["fundingCacheReused"] = True
    elif client:
        begin = max(scope_start, asof - 89 * DAY)  # Stay conservatively inside the endpoint's 90-day retention.
        try:
            raw_bills, proof = fetch_pages(client, "/api/v5/account/bills-archive", {"instType": "SWAP", "type": "8", "begin": str(begin), "end": str(asof), "limit": "100"})
            allowed = ("billId", "instId", "ccy", "type", "subType", "ts", "balChg", "pnl", "fee", "ordId")
            bills = [{k: b.get(k) for k in allowed} for b in raw_bills]
            funding_coverage = {**proof, "startMs": begin, "endMs": asof, "queriedAtUtc": utc(asof), "endpoint": "/api/v5/account/bills-archive", "type": "8", "retentionNote": "Conservative 89-day covered window; older trades remain unknown."}
            write(out / "funding-bills.json", {"rows": bills, "coverage": funding_coverage})
        except Exception as exc:
            report["networkErrors"].append({"scope": "funding_bills", "errorType": type(exc).__name__})
    orders = read(out / "orders.json", {})
    if client:
        candidates = {(f["instId"], str(f["ordId"])) for f in fills if ms(f) >= asof - 5 * DAY}
        allowed = ("instId", "ordId", "ordType", "side", "state", "px", "avgPx", "sz", "accFillSz", "cTime", "uTime", "tpTriggerPx", "slTriggerPx")
        for inst, order in sorted(candidates):
            if order in orders and recently_queried(orders[order].get("snapshotAtUtc")):
                continue
            try:
                data = client.get("/api/v5/trade/order", params={"instId": inst, "ordId": order}).get("data", [])
                if data:
                    orders[order] = {"row": {k: data[0].get(k) for k in allowed}, "snapshotAtUtc": utc(asof), "isOriginalPlacementSnapshot": False}
            except Exception as exc:
                report["networkErrors"].append({"scope": "order_snapshot", "ordId": order, "errorType": type(exc).__name__})
        write(out / "orders.json", orders)
    algo_orders = read(out / "algo-orders.json", {})
    if client:
        fetched_algo = []
        for ord_type in ("oco", "conditional"):
            try:
                rows = client.get("/api/v5/trade/orders-algo-pending", params={"instType": "SWAP", "ordType": ord_type, "limit": "100"}).get("data", [])
                if isinstance(rows, list):
                    fetched_algo.extend(rows)
            except Exception as exc:
                report["networkErrors"].append({"scope": f"algo_pending_{ord_type}", "errorType": type(exc).__name__})
            for state in ("effective", "canceled"):
                try:
                    rows, _ = fetch_pages(client, "/api/v5/trade/orders-algo-history", {"instType": "SWAP", "ordType": ord_type, "state": state, "limit": "100"}, cursor="algoId", max_pages=10)
                    fetched_algo.extend(rows)
                except Exception as exc:
                    report["networkErrors"].append({"scope": f"algo_history_{ord_type}_{state}", "errorType": type(exc).__name__})
        algo_orders = merge_algo_orders(algo_orders, fetched_algo, utc(asof))
        write(out / "algo-orders.json", algo_orders)
    if args.refresh:
        by_inst = defaultdict(list)
        for t in episodes:
            by_inst[t["instrument"]].append(t)
        def refresh_instrument(item):
            inst, trades = item
            for t in trades:
                start = (t["entry_ms"] // MINUTE - args.pre_roll) * MINUTE
                end = min((t["final_exit_ms"] or asof) // MINUTE * MINUTE + MINUTE, asof)
                for kind in ("last", "mark"):
                    market.fetch(inst, start if kind == "last" else t["entry_ms"] // MINUTE * MINUTE, end, kind)
        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(refresh_instrument, sorted(by_inst.items())))
    docs = read(root / ".scratch/review-doc-source-latest.json", {})
    doc_matches, doc_pending = document_evidence(docs)
    records, pack_sizes = [], []
    for episode in sorted(episodes, key=lambda t: (t["entry_ms"], t["trade_id"]), reverse=True):
        tid = episode["trade_id"]
        audit, prior = old_audit.get(tid, {}), old_research.get(tid, {})
        trade = {**episode, "exchange": "OKX", "contract_metadata": meta.get(episode["instrument"], {}), "doc": audit.get("doc"), "strategy_exit_basis": audit.get("strategy_exit_basis")}
        plan = cfg.get("trades", {}).get(tid, {})
        calculated = {"trade_id": tid, "instrument": episode["instrument"], "direction": episode["side"], "entry": episode["entry_reference"],
                      "initial_sl": plan.get("initial_sl", prior.get("initial_sl")), "initial_tp": plan.get("initial_tp", prior.get("initial_tp")),
                      "sl_status": plan.get("sl_status", prior.get("sl_status")), "tp_status": plan.get("tp_status", prior.get("tp_status")),
                      "source": prior.get("source"), "conflicts": prior.get("conflicts", []), "actual": {}, "counterfactual": {}, "account": {}, "profit_capture": {}}
        trade["strategy_group"] = plan.get("strategy_group", audit.get("strategy_group", "unknown"))
        base = audited_document_fields(builder.make_record(trade, calculated), audit, docs)
        explicit_exit = plan.get("strategy_exit_ms")
        if explicit_exit is not None:
            if any(ms(f) == explicit_exit for f in trade["exits"]):
                base["values"]["strategyExitTime"] = builder.stamp(explicit_exit, local=True)
                base["provenance"]["fieldSources"]["strategyExitTime"] = {"path": str(args.plans), "status": "audited_explicit_strategy_exit_matching_execution", "executionTimeMs": explicit_exit}
            else:
                base["provenance"].setdefault("conflicts", []).append({"field": "strategyExitTime", "plannedSourceMs": explicit_exit, "reason": "does_not_match_current_exit_execution"})
        r = merge_annotations(base, old_feed.get(tid))
        funding = funding_for_trade(trade, bills, funding_coverage, asof)
        r["values"]["funding"] = funding["amount"]
        r["values"]["actualR"] = None  # Root/browser recomputes against this feed's current facts and packs.
        r["values"]["rBasis"] = "Net Including Funding" if funding["allCostsKnown"] else "After Fees Before Funding"
        r["provenance"].update(funding=funding, initialInventoryBasis=cfg["initial_inventory_basis"],
                               sourceDocs={"path": ".scratch/review-doc-source-latest.json", "modifiedTime": docs.get("modified_time"), "exactIdEvidence": doc_matches.get(tid, []),
                                           "auditedDocTradeId": (audit.get("doc") or {}).get("doc_trade_id"),
                                           "unresolvedJoin": not bool(doc_matches.get(tid) or r["provenance"].get("auditedDocumentEvidence"))})
        r["provenance"]["fundingBills"] = [{key: bill.get(key) for key in ("billId", "ts", "instId", "pnl", "balChg", "type", "subType", "ccy")}
                                          for bill in bills if str(bill.get("billId")) in funding["billIds"]]
        r["provenance"]["sourceFiles"] = [str(albrooks / "data/fills_archive.json"), "data/review-sync/fills_archive.json", "data/review-sync/funding-bills.json", str(args.plans)]
        r["provenance"]["fieldSources"]["fees"] = {"path": "data/review-sync/fills_archive.json", "status": "current_exchange_fill_archive"}
        r["provenance"]["fieldSources"]["funding"] = {"path": "data/review-sync/funding-bills.json", "status": funding["status"]}
        first_order = str(trade["entries"][0]["ordId"])
        if first_order in orders:
            snapshot = orders[first_order]
            r["provenance"]["orderSnapshot"] = snapshot
            r["provenance"]["orderSnapshotNote"] = "A current historical-order snapshot can contain modified attached SL/TP; never use it to prove original SL."
            actual_type = {"limit": "Limit", "post_only": "Limit", "market": "Market"}.get(snapshot["row"].get("ordType"))
            if actual_type:
                if r["values"].get("orderType") not in (None, "", actual_type):
                    r["provenance"].setdefault("conflicts", []).append({"field": "orderType", "retainedReview": r["values"]["orderType"], "exchangeSnapshot": actual_type})
                else:
                    r["values"]["orderType"] = actual_type
        candidates = match_candidate_plan_orders(trade, algo_orders, asof)
        if candidates:
            r["provenance"]["candidatePlanOrders"] = candidates
            r["provenance"]["candidatePlanOrdersNote"] = "OKX 止盈止损策略委托首见快照与修改历史；人工点选确认后才写入原始 SL / TP，不自动覆盖。"
        pack = market_pack(market, trade, asof, args.pre_roll)
        relative = Path("data/review-market") / (tid + ".json.gz")
        raw = json.dumps(pack, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
        target = root / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        compressed = gzip.compress(raw, mtime=0)
        target.write_bytes(compressed)
        r["extensions"].update(marketFile=str(relative), marketCompression="gzip")
        if tid in {builder.CL_ID, builder.ZEC_ID}:
            fallback = relative.with_suffix("")
            (root / fallback).write_bytes(raw)
            r["extensions"]["marketFallbackFile"] = str(fallback)
        r["research"] = {"tradeId": tid, "status": "pending_recalculation", "source": "data/review-sync/report.json", "asof": utc(pack["asofMs"]),
                         "basis": {k: r["values"].get(k) for k in ("entry", "initialSL", "quantity", "pointValue", "fees", "funding")}}
        if prior:
            r["provenance"]["previousResearchSnapshot"] = {"path": str(builder.RESEARCH), "asof": prior.get("calculated_asof_utc"), "note": "Preserved source only, not the current calculation."}
        pack_sizes.append({"tradeId": tid, "plainBytes": len(raw), "gzipBytes": len(compressed), "priceRows": len(pack["priceRows"]), "markRows": len(pack["markRows"]), "complete": pack["complete"], "asofMs": pack["asofMs"]})
        records.append(r)
    report.update(records=len(records), closed=sum(t["closed"] for t in episodes), open=sum(not t["closed"] for t in episodes),
                  fillCount=len(fills), archiveFirstFillUtc=utc(min(ms(f) for f in fills)), archiveLastFillUtc=utc(max(ms(f) for f in fills)),
                  initialInventoryBasis=cfg["initial_inventory_basis"], fundingCoverage=funding_coverage, fundingRows=len(bills),
                  fundingVerifiedClosed=sum(r["provenance"]["funding"]["allCostsKnown"] for r in records),
                  orderSnapshots=len(orders), algoOrderSnapshots=len(algo_orders), fillConflicts=conflicts, marketConflicts=market.conflicts,
                  marketErrors=market.errors, packs=pack_sizes, totalPlainBytes=sum(p["plainBytes"] for p in pack_sizes),
                  totalGzipBytes=sum(p["gzipBytes"] for p in pack_sizes), docPendingMappings=doc_pending)
    report["documentImport"] = {"auditedExactParagraphJoins": sum(bool(r["provenance"].get("auditedDocumentEvidence")) for r in records),
                                "populated": {key: sum(r["values"].get(key) not in (None, "", []) for r in records) for key in ("initialSL", "initialTP", "thesis", "managementNotes", "psychology", "quality", "qualityBasis", "reviewState", "strategyExitTime")}}
    feed = {"schema": "trade-review-import-library", "version": 2, "asofUtc": utc(asof), "archiveLastFillUtc": report["archiveLastFillUtc"],
            "initialInventoryBasis": cfg["initial_inventory_basis"], "sourceFiles": [{"path": str(albrooks / "data/fills_archive.json"), "sha256": hashlib.sha256(json.dumps(upstream, sort_keys=True).encode()).hexdigest()}],
            "coverageNote": "Archive-based reconstruction; initial inventory not independently certified. Missing market/bills remain unknown. Subjective review preserved by exact Trade ID. Recalculation pending.",
            "syncReport": "data/review-sync/report.json", "records": records}
    if len({r["tradeId"] for r in records}) != len(records):
        raise ValueError("Duplicate feed Trade ID")
    write(out / "report.json", report)
    write(root / "data/review-imports-v2.json", feed)
    return report


def cli():
    p = argparse.ArgumentParser(description=__doc__)
    modes = p.add_mutually_exclusive_group()
    modes.add_argument("--refresh", action="store_true", help="Read-only GET refresh of fills, bills, recent orders and missing public candles")
    modes.add_argument("--offline", action="store_true")
    modes.add_argument("--no-fetch", action="store_true", help="Alias for a strictly local rebuild")
    p.add_argument("--root", type=Path, default=ROOT)
    p.add_argument("--research-root", type=Path, default=ROOT / "research/mfe_mae_2026")
    dashboard = Path.home() / "code/web3/trade-dashboard"
    legacy = Path.home() / "code/web3/albrooks"
    p.add_argument("--dashboard-root", "--albrooks-root", dest="albrooks_root", type=Path, metavar="DASHBOARD_ROOT",
                   default=dashboard if dashboard.exists() or not legacy.exists() else legacy,
                   help="成交归档项目目录（旧 --albrooks-root 参数仍兼容）")
    p.add_argument("--plans", type=Path, default=ROOT / "data/review-sync/plans.json")
    p.add_argument("--asof", type=parse_ms)
    p.add_argument("--timeout", type=int, default=8)
    p.add_argument("--pre-roll", type=int, default=1440)
    args = p.parse_args()
    result = build_sync(args)
    print(json.dumps({key: result[key] for key in ("records", "closed", "open", "fillCount", "archiveLastFillUtc", "fundingRows", "fundingVerifiedClosed", "orderSnapshots", "totalGzipBytes")}))
    print(json.dumps({"networkErrors": len(result["networkErrors"]), "marketErrors": len(result["marketErrors"]), "report": "data/review-sync/report.json"}))


if __name__ == "__main__":
    cli()
