#!/usr/bin/env python3
"""Build offline V2 review imports; never update source or production trades.

Only the three named output artifacts are written. Exchange execution facts,
document claims, cached research, and the two current user examples retain
separate provenance. No credentials, live APIs, or inferred signal times.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import math
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STUDY = Path("research/mfe_mae_2026")
RECONCILED = STUDY / "reconciled_trades.json"
RESEARCH = STUDY / "preview/mfe-mae.json"
MAIN_DATA = Path("data/trades.json")
CL_ID = "OKX-CL-USDT-SWAP-1796598595451"
ZEC_ID = "OKX-ZEC-USDT-SWAP-1796564523597"
BJ = timezone(timedelta(hours=8))
USER_SOURCE = "user-task-2026-12-10"
CL_USER_TEXT = (
    "2026年12月7日 CL Long。Entry82.90，SL81.43，18张。1H强势阴线收盘确认后依据相对力度主动减仓16张88.89%，"
    "此前同向K线振幅约1.6%，反向约2%，含影线高低区间；比例主观非固定；剩余2张有意保留后止损退出，不是操作残余。"
    "出现反应后等待回调入场，参考信号K线最高点。IMB回踩次数当时未关注。"
)
ZEC_USER_TEXT = (
    "12/6 ZEC Long Entry792.99 SL780 TP933；历史MFE4.828R MAE0.229R，实际扣成交费未含资金费约+.174R；"
    "强阴线后没有立即退出，而持续下跌接近保本才主动全部平仓，风险警告时间未知不能复制exitTime；"
    "心理害怕部分止盈后少赚、缺少成熟提前退出规则。"
)


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def decimal_text(value):
    if value is None or value == "":
        return None
    value = Decimal(str(value))
    if not value.is_finite():
        raise ValueError("Non-finite source decimal")
    return format(value, "f")


def stamp(ms, *, local=False):
    if ms is None:
        return None
    value = datetime.fromtimestamp(int(ms) / 1000, timezone.utc)
    if local:
        return value.astimezone(BJ).strftime("%Y-%m-%dT%H:%M:%S")
    return value.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def finite(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def metric(bounds, source, *, strict=True):
    low, high = bounds if isinstance(bounds, (list, tuple)) and len(bounds) == 2 else (None, None)
    low = low if finite(low) else None
    high = high if finite(high) else None
    state, value = "unknown", None
    if strict and low is not None and high is not None and low <= high:
        state = "exact" if abs(high - low) <= 1e-8 else "interval"
        value = low if state == "exact" else None
    result = {"state": state, "value": value, "lower": low, "upper": high, "source": source}
    if not strict:
        result["reason"] = "initial_risk_not_strictly_confirmed"
    return result


def source_file(root, relative):
    return {"path": str(relative), "sha256": hashlib.sha256((root / relative).read_bytes()).hexdigest()}


def fill_time(fill):
    return int(fill.get("fillTime") or fill["ts"])


def fill_size(fill):
    return Decimal(str(fill["allocated_size"]))


def group_fills(fills):
    groups = defaultdict(list)
    for fill in fills:
        key = (str(fill["ordId"]), fill_time(fill), Decimal(str(fill["fillPx"])))
        groups[key].append(fill)
    return sorted(groups.items(), key=lambda row: (row[0][1], row[0][0], row[0][2]))


def fill_provenance(fill, role):
    keys = ("billId", "ordId", "tradeId", "fillTime", "ts", "fillSz", "allocated_size", "fillPx", "fee", "feeCcy", "fillPnl", "side", "instId", "instType")
    result = {key: fill.get(key) for key in keys}
    result.update(role=role, source=str(RECONCILED), executionTimeMs=fill_time(fill))
    return result


def evidence(status, value):
    if value is None:
        return None
    if status == "okx_algo_order":
        return "order"
    # A confirmed document/user statement is not proof of the actual order.
    return "user" if status in {"recorded", "confirmed", "order_screenshot_recorded"} else "estimate"


def execution_event(kind, key, fills):
    order, ms, price = key
    return {
        "id": f"{kind}-{order}-{ms}-{decimal_text(price)}", "kind": kind,
        "executionTime": stamp(ms, local=True), "price": decimal_text(price),
        "quantity": decimal_text(sum((fill_size(f) for f in fills), Decimal(0))),
        "signalTime": None, "signalTF": None, "reason": None,
        "preplannedPercent": None, "intentionalRemainder": None,
        "source": str(RECONCILED), "executionTimeMs": ms,
        "fillBillIds": [str(f["billId"]) for f in sorted(fills, key=lambda f: str(f["billId"]))],
        "fees": decimal_text(sum((Decimal(str(f.get("fee") or "0")) for f in fills), Decimal(0))),
        "grossPnl": decimal_text(sum((Decimal(str(f.get("fillPnl") or "0")) for f in fills), Decimal(0))),
    }


def make_record(trade, calculated):
    tid = trade["trade_id"]
    if tid != calculated["trade_id"] or trade["instrument"] != calculated["instrument"] or trade["side"] != calculated["direction"]:
        raise ValueError("Execution/research identity mismatch: " + tid)
    entries = sorted(trade["entries"], key=lambda f: (fill_time(f), str(f["billId"])))
    if not entries:
        raise ValueError("Episode has no entries: " + tid)
    initial_order = str(entries[0]["ordId"])
    initial_fills = [f for f in entries if str(f["ordId"]) == initial_order]
    initial_qty = sum((fill_size(f) for f in initial_fills), Decimal(0))
    orders = {str(f["ordId"]) for f in entries}
    metadata = trade.get("contract_metadata") or {}
    multiplier = None
    if metadata.get("ctVal") not in (None, "") and metadata.get("ctMult") not in (None, ""):
        multiplier = Decimal(str(metadata["ctVal"])) * Decimal(str(metadata["ctMult"]))
    doc = trade.get("doc") or {}
    sl, tp = calculated.get("initial_sl"), calculated.get("initial_tp")
    values = {
        "tradeId": tid, "symbol": trade["instrument"].replace("-USDT-SWAP", "/USDT"),
        "instrument": trade["instrument"], "exchange": trade.get("exchange"),
        "direction": trade["side"], "status": "closed" if trade["closed"] else "open",
        "instrumentType": "USDT 永续" if metadata.get("ctType") == "linear" and metadata.get("settleCcy") == "USDT" else None,
        "tradeCategory": {"main_ICT": "ICT/SMC主策略", "non_main_PA": "PA尝试", "non_main_event": "消息驱动"}.get(trade.get("strategy_group")),
        "entry": decimal_text(calculated.get("entry")), "initialSL": decimal_text(sl), "initialTP": decimal_text(tp),
        "entryTime": stamp(trade["entry_ms"], local=True),
        "exitTime": stamp(trade.get("final_exit_ms"), local=True),
        "exit": None, "quantity": decimal_text(initial_qty), "quantityUnit": "合约张数",
        "quantityEvidence": "fills", "slEvidence": evidence(calculated.get("sl_status"), sl),
        "tpEvidence": evidence(calculated.get("tp_status"), tp),
        "pointValue": decimal_text(multiplier), "contractEvidence": "metadata" if multiplier is not None else None,
        "contractType": metadata.get("ctType"), "entryComposition": "multiple" if len(orders) > 1 else "single",
        "fees": decimal_text(trade.get("fees")), "funding": decimal_text(trade.get("funding")),
        "grossPnl": decimal_text(trade.get("gross_realized_pnl")),
        "actualR": decimal_text(calculated.get("actual_r_after_fees_before_funding")),
        "rBasis": "After Fees Before Funding", "quality": None,
        "planTiming": None, "plannedEntry": None, "reviewModel": None,
        "confirmationMode": None, "required": None, "entryModel": None,
        "orderType": doc.get("entry_model") if doc.get("entry_model") in {"Limit", "Market", "Stop"} else None,
        "positionRemainder": None,
        "costNotes": "成交费来自成交档案；实际资金费未知，不宣称完整净 R。",
    }
    if trade["closed"] and trade["exits"]:
        qty = sum((fill_size(f) for f in trade["exits"]), Decimal(0))
        values["exit"] = decimal_text(sum((fill_size(f) * Decimal(str(f["fillPx"])) for f in trade["exits"]), Decimal(0)) / qty)
    events = []
    for key, fills in group_fills(entries):
        if key[0] != initial_order:
            events.append(execution_event("add", key, fills))
    for key, fills in group_fills(trade["exits"]):
        events.append(execution_event("exit", key, fills))
    events.sort(key=lambda e: (e["executionTimeMs"], e["id"]))
    legs = []
    for order in sorted(orders, key=lambda o: min(fill_time(f) for f in entries if str(f["ordId"]) == o)):
        fills = [f for f in entries if str(f["ordId"]) == order]
        qty = sum((fill_size(f) for f in fills), Decimal(0))
        legs.append({"id": "entry-" + order, "time": stamp(min(fill_time(f) for f in fills), local=True),
                     "entry": decimal_text(sum((fill_size(f) * Decimal(str(f["fillPx"])) for f in fills), Decimal(0)) / qty),
                     "quantity": decimal_text(qty), "quantityEvidence": "fills",
                     "sl": values["initialSL"] if len(orders) == 1 else None,
                     "evidence": values["slEvidence"] if len(orders) == 1 else None,
                     "pointValue": values["pointValue"], "contractEvidence": values["contractEvidence"],
                     "note": "逐腿原始止损与事先风险预算未确认。" if len(orders) > 1 else None})
    targets = [{"id": "original-tp", "price": values["initialTP"], "percent": None,
                "evidence": values["tpEvidence"], "note": "原始分配比例未记录。"}] if tp is not None else []
    research_source = str(RESEARCH) + "#trade_id=" + tid
    actual, simulation, account = calculated.get("actual", {}), calculated.get("counterfactual", {}), calculated.get("profit_capture", {})
    def window(window_data, simulated=False):
        excursions = window_data.get("excursion_bounds") or {}
        strict = bool(window_data.get("strict_r"))
        result = {"mfe": metric(window_data.get("mfe_r_bounds", excursions.get("mfe_r_bounds")), research_source, strict=strict),
                  "mae": metric(window_data.get("mae_r_bounds", excursions.get("mae_r_bounds")), research_source, strict=strict),
                  "touches": copy.deepcopy(window_data.get("touches", {})) if strict else {key: None for key in window_data.get("touches", {})},
                  "startTime": stamp(window_data.get("start_ms"), local=True),
                  "endTime": stamp(window_data.get("end_ms", window_data.get("research_end_ms")), local=True),
                  "source": research_source, "timeframe": "1m",
                  "completeness": window_data.get("status"), "strictRisk": strict,
                  "gaps": copy.deepcopy(window_data.get("gaps")), "openAsOf": window_data.get("open_asof")}
        if not strict:
            result["rawTouchesBeforeRiskConfirmation"] = copy.deepcopy(window_data.get("touches", {}))
        if simulated:
            result.update(outcome=window_data.get("status"), reason=window_data.get("reason"),
                          grossR=window_data.get("gross_r"),
                          researchEndTime=stamp(window_data.get("research_end_ms"), local=True))
        return result
    research = {"tradeId": tid, "asof": calculated.get("calculated_asof_utc"), "source": research_source,
                "basis": {key: values[key] for key in ("entry", "initialSL", "quantity", "pointValue", "fees", "funding")},
                "actual": window(actual), "simulation": window(simulation, True),
                "account": {"peak": metric(account.get("peak_equity_r_bounds"), research_source, strict=bool(calculated.get("strict_r"))),
                            "giveback": metric(account.get("giveback_r_bounds"), research_source, strict=bool(calculated.get("strict_r"))),
                            "costBasis": "After Fees Before Funding", "fundingIncluded": False,
                            "retentionPercentBounds": copy.deepcopy(account.get("retention_percent_bounds")),
                            "retentionStatus": account.get("retention_status"),
                            "raw": copy.deepcopy(calculated.get("account", {}))}}
    field_sources = {key: {"path": str(RECONCILED), "status": "exchange_fill_archive"} for key in
                     ("entry", "entryTime", "exit", "exitTime", "quantity", "fees", "grossPnl")}
    for key, status in (("initialSL", "sl_status"), ("initialTP", "tp_status")):
        field_sources[key] = {"path": str(RESEARCH), "status": calculated.get(status),
                             "kind": "document_claim_not_original_order", "document": calculated.get("source"),
                             "evidence": copy.deepcopy(doc.get("initial_sl_evidence" if key == "initialSL" else "initial_tp_evidence"))}
    field_sources["pointValue"] = {"path": str(RECONCILED), "status": "public_contract_metadata", "formula": "ctVal * ctMult"}
    field_sources["actualR"] = {"path": str(RESEARCH), "status": "calculated_after_execution_fees_before_funding"}
    field_sources["orderType"] = {"path": str(RECONCILED), "status": "document_claim" if values["orderType"] else "unknown", "note": "execType maker/taker does not establish order type."}
    return {"schema": "trade-review", "version": 2, "tradeId": tid, "values": values,
            "targets": targets, "riskLegs": legs, "events": events, "research": research,
            "provenance": {"sourceFiles": [str(RECONCILED), str(RESEARCH)], "fieldSources": field_sources,
                           "fills": [fill_provenance(f, role) for role, key in (("entry", "entries"), ("exit", "exits")) for f in trade[key]],
                           "quantityMeaning": "初始首单数量（非累计加仓量）", "timePrecision": "UI times show seconds; exact fillTime/ts milliseconds remain in fills and event executionTimeMs.",
                           "document": copy.deepcopy(calculated.get("source")), "conflicts": copy.deepcopy(calculated.get("conflicts", [])),
                           "strategyExitBasis": trade.get("strategy_exit_basis"),
                           "mainDataLink": None, "mainDataLinkReason": "Main document IDs do not share the exchange episode trade_id; no symbol/date guessing."},
            "extensions": {"entryWeighted": trade.get("entry_weighted"), "contractMetadata": {key: metadata.get(key) for key in ("instId", "ctType", "ctVal", "ctMult", "ctValCcy", "lotSz", "tickSz", "settleCcy")}}}


def hourly_candles(root, trade):
    instrument = trade["instrument"]
    folder = STUDY / "market" / instrument / "1m"
    candles, paths, urls = {}, defaultdict(set), set()
    start = trade["entry_ms"] // 3600000 * 3600000
    end = ((trade.get("final_exit_ms") or trade.get("strategy_exit_ms") or trade["entry_ms"]) // 3600000 + 1) * 3600000
    for path in sorted((root / folder).glob("*.json")):
        data = load(path)
        if not isinstance(data.get("data"), list):
            continue  # Cache manifests contain no candles.
        if data.get("instrument") != instrument or data.get("bar", "1m") != "1m":
            raise ValueError("Candle identity mismatch: " + str(path))
        for raw in data["data"]:
            ts = int(raw[0])
            if raw[-1] != "1" or not start <= ts < end:
                continue
            row = tuple(Decimal(str(x)) for x in raw[1:5])
            o, h, low, c = row
            if ts % 60000 or min(row) <= 0 or h < max(o, c, low) or low > min(o, c, h):
                raise ValueError("Invalid cached OHLC")
            if ts in candles and candles[ts] != row:
                raise ValueError("Conflicting cached OHLC")
            candles[ts] = row
            paths[ts].add(str(path.relative_to(root)))
            if data.get("url"):
                urls.add(data["url"])
    hours, used, excluded = [], set(), []
    for hour in range(start, end, 3600000):
        timestamps = list(range(hour, hour + 3600000, 60000))
        if not all(ts in candles for ts in timestamps):
            excluded.append(stamp(hour))
            continue
        rows = [candles[ts] for ts in timestamps]
        hours.append({"time": stamp(hour), "open": decimal_text(rows[0][0]), "high": decimal_text(max(c[1] for c in rows)),
                      "low": decimal_text(min(c[2] for c in rows)), "close": decimal_text(rows[-1][3]), "confirmed": True})
        for ts in timestamps:
            used.update(paths[ts])
    source = "OKX same-contract confirmed 1m last-price candles, aggregated from exactly 60 consecutive minutes; event reference only."
    return {"schema": "trade-review-candles", "version": 1, "instrument": instrument, "timeframe": "1H",
            "source": source, "completeness": "complete hours only", "candles": hours,
            "excludedIncompleteHours": excluded}, sorted(used), sorted(urls)


def make_fixture(base, which):
    record = copy.deepcopy(base)
    values = record["values"]
    text = CL_USER_TEXT if which == "cl" else ZEC_USER_TEXT
    record["provenance"]["userTask"] = {"source": USER_SOURCE, "text": text,
                                          "note": "Only this acceptance fixture includes current user supplements; the 54-record history library is unchanged."}
    # Do not reuse a document quality rating for the current user's new review.
    values["quality"] = None
    if which == "cl":
        values.update(initialSL="81.43", slEvidence="user", entryModel="Reaction + Pullback",
                      entryLocation=["信号K线最高点"], poiTouches="当时未关注",
                      positionRemainder="intentional", exitReasons=["反向力度防御", "原始SL"],
                      riskEvidenceNote="用户事后明确确认原始 SL 81.43；不是原始委托证明。",
                      logicNotes="出现反应后等待回调入场，参考信号K线最高点。", actualR=None,
                      stopFillPrice="81.12")
        record["riskLegs"][0].update(sl="81.43", evidence="user", note=USER_SOURCE)
        exits = [event for event in record["events"] if event["kind"] == "exit"]
        if len(exits) != 2 or [e["quantity"] for e in exits] != ["16", "2"]:
            raise ValueError("Unexpected CL acceptance fills")
        exits[0].update(reason="反向力度防御", signalTF="1H", confirmation="收盘确认", signalRole="实际退出信号",
                        signalType="反向强势K线", signalTime=None, preplannedPercent="no", intentionalRemainder="yes",
                        recordedRemaining="2", candleTF="1H", measure="range", forwardPercent="1.6", reversePercent="2",
                        estimateDenominator="", denominator=None, forwardTime=None, reverseTime=None,
                        strengthNote="用户近似观察：此前同向约1.6%，反向约2%，均含影线高低区间；归一化分母和对应K线时间未记录，不能据实际退出时间补造。",
                        note="主观决定先减16张（16/18，约88.89%）；有意保留2张，不是操作残余。")
        exits[0].update({prefix + suffix: None for prefix in ("forward", "reverse") for suffix in ("Open", "High", "Low", "Close")})
        exits[1].update(reason="原始SL", signalType="原始SL触发", signalTime=None, intentionalRemainder="na",
                        recordedRemaining="0", note="用户确认有意保留的2张后续止损；执行价来自真实成交，不等于原始SL价。")
        fields = ["initialSL", "slEvidence", "entryModel", "entryLocation", "poiTouches", "positionRemainder", "exitReasons"]
        record["provenance"]["fieldSources"]["stopFillPrice"] = {"path": str(RECONCILED), "status": "exchange_fill_price", "classificationSource": USER_SOURCE}
    else:
        values.update(initialSL="780", initialTP="933", slEvidence="user", tpEvidence="user",
                      psychology=["害怕少赚", "缺乏管理规则"], exitReasons=["反向信号后延迟退出"],
                      riskEvidenceNote="用户事后确认 SL780、TP933；保留来源，不冒充原始委托。",
                      managementNotes="强阴线后没有立即退出，持续下跌接近保本后主动全部平仓；风险警告时间未记录。")
        exits = [event for event in record["events"] if event["kind"] == "exit"]
        if len(exits) != 1 or exits[0]["quantity"] != "6":
            raise ValueError("Unexpected ZEC acceptance fills")
        exits[0].update(reason="反向信号后延迟退出", signalTime=None, signalTF=None,
                        signalRole="实际退出信号", intentionalRemainder="na", recordedRemaining="0",
                        note="真实退出时间不代表强阴线风险警告的出现时间。")
        record["events"].insert(0, {"id": "zec-reverse-candle-warning", "kind": "warning", "signalType": "反向强势K线",
                                    "signalRole": "风险警告", "signalTime": None, "executionTime": None,
                                    "signalTF": None, "price": None, "quantity": None,
                                    "source": USER_SOURCE, "note": "风险警告早于实际退出，但具体出现时间未知；不复制实际平仓时间。"})
        fields = ["initialSL", "initialTP", "slEvidence", "tpEvidence", "psychology", "exitReasons", "managementNotes"]
    for event in record["events"]:
        if event["kind"] == "exit":
            event["annotationSource"] = USER_SOURCE
            event["annotationNote"] = "Execution time/quantity/price/fees remain exchange facts; exit rationale and signal annotations are the current user's statement."
    for key in fields:
        previous = record["provenance"]["fieldSources"].get(key)
        record["provenance"]["fieldSources"][key] = {"source": USER_SOURCE, "status": "explicit_user_statement", "previous": previous}
    return record


def build_artifacts(root=ROOT):
    trades, research, main = load(root / RECONCILED), load(root / RESEARCH), load(root / MAIN_DATA)
    by_id = {row["trade_id"]: row for row in research["trades"]}
    identities = [row["trade_id"] for row in trades]
    if len(set(identities)) != len(identities) or len(by_id) != len(research["trades"]) or set(identities) != set(by_id):
        raise ValueError("Research/execution trade IDs are not unique 1:1")
    records, candle_inputs = [], set()
    for trade in sorted(trades, key=lambda t: (t["entry_ms"], t["trade_id"])):
        record = make_record(trade, by_id[trade["trade_id"]])
        if trade["trade_id"] in {CL_ID, ZEC_ID}:
            bundle, paths, urls = hourly_candles(root, trade)
            record["extensions"]["candles"] = bundle
            record["provenance"].update(candleInputPaths=paths, candleSourceUrls=urls,
                                        candleLimitations="Whole 1H bars may overlap time outside the position; reference selection does not identify a risk-signal time.")
            record["provenance"]["sourceFiles"].extend(paths)
            candle_inputs.update(paths)
        records.append(record)
    sources = [source_file(root, p) for p in [RECONCILED, RESEARCH, MAIN_DATA, *map(Path, sorted(candle_inputs))]]
    library = {"schema": "trade-review-import-library", "version": 2, "asofUtc": research["asof_utc"],
               "archiveLastFillUtc": research.get("archive_last_fill_utc"), "sourceFiles": sources,
               "coverageNote": research.get("coverage_note"), "initialInventoryBasis": research.get("initial_inventory_basis"),
               "mainData": {"path": str(MAIN_DATA), "recordsInspected": len(main.get("trades", [])),
                            "joined": False, "reason": "No exact shared trade_id key; source document IDs are not exchange episode IDs."},
               "records": records}
    selected = {r["tradeId"]: r for r in records}
    return {Path("data/review-imports-v2.json"): library,
            Path("tests/fixtures/review-v2-cl.json"): make_fixture(selected[CL_ID], "cl"),
            Path("tests/fixtures/review-v2-zec.json"): make_fixture(selected[ZEC_ID], "zec")}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Validate deterministic outputs without writing files")
    args = parser.parse_args()
    artifacts = build_artifacts()
    for relative, data in artifacts.items():
        serialized = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
        path = ROOT / relative
        if args.check:
            if not path.exists() or path.read_text(encoding="utf-8") != serialized:
                raise SystemExit("Stale or missing import artifact: " + str(relative))
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(serialized, encoding="utf-8")
    print(json.dumps({"records": len(artifacts[Path('data/review-imports-v2.json')]["records"]),
                      "outputs": [str(p) for p in artifacts], "checked_only": args.check}))


if __name__ == "__main__":
    main()
