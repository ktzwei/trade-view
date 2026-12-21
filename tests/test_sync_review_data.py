import copy
import importlib.util
from pathlib import Path
import unittest


SPEC = importlib.util.spec_from_file_location("review_sync_under_test", Path(__file__).resolve().parents[1] / "scripts/sync_review_data.py")
sync = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(sync)


def episode(closed=True):
    return {"instrument": "CL-USDT-SWAP", "entry_ms": 20, "final_exit_ms": 60 if closed else None, "closed": closed}


def coverage(**patch):
    return {"complete": True, "terminalShortPage": True, "startMs": 10, "endMs": 100, **patch}


def bill(**patch):
    return {"billId": "funding-1", "instId": "CL-USDT-SWAP", "ts": "40", "type": "8", "subType": "173", "ccy": "USDT", "balChg": "0", "pnl": "-0.25", **patch}


class SyncReviewDataTests(unittest.TestCase):
    def test_fill_identity_deduplicates_and_retains_conflicting_sources(self):
        original = {"billId": "one", "fillTime": "20", "fee": "-0.1"}
        updated = {**original, "fee": "-0.2"}
        rows, conflicts = sync.merge_fills([("archive", [original]), ("fresh", [copy.deepcopy(original), updated])])
        self.assertEqual(rows, [original])
        self.assertEqual(len(conflicts), 1)
        self.assertEqual(conflicts[0]["retained"]["fee"], "-0.1")
        self.assertEqual(conflicts[0]["incoming"]["fee"], "-0.2")

    def test_empty_funding_is_zero_only_after_complete_closed_window_query(self):
        result = sync.funding_for_trade(episode(), [], coverage(), 100)
        self.assertEqual(result["amount"], "0")
        self.assertTrue(result["allCostsKnown"])
        for proof in [coverage(complete=False), coverage(startMs=30), coverage(endMs=50), coverage(terminalShortPage=False), {}]:
            result = sync.funding_for_trade(episode(), [], proof, 100)
            self.assertIsNone(result["amount"])
            self.assertFalse(result["allCostsKnown"])

    def test_open_funding_cannot_be_called_final_net(self):
        result = sync.funding_for_trade(episode(False), [bill()], coverage(), 100)
        self.assertEqual(result["accumulatedObservedUsdt"], "-0.25")
        self.assertIsNone(result["amount"])
        self.assertFalse(result["allCostsKnown"])
        self.assertEqual(result["status"], "open")

    def test_signed_cashflow_is_from_account_bills_not_a_public_rate(self):
        result = sync.funding_for_trade(episode(), [bill(), bill(billId="funding-2", subType="174", pnl="0.1")], coverage(), 100)
        self.assertEqual(result["amount"], "-0.15")

    def test_zero_account_balance_change_does_not_erase_real_funding_pnl(self):
        result = sync.funding_for_trade(episode(), [bill(pnl="0.0022663417058374", balChg="0")], coverage(), 100)
        self.assertEqual(result["amount"], "0.0022663417058374")
        self.assertEqual(result["amountField"], "pnl")

    def test_duplicate_funding_is_not_double_counted_and_conflicts_are_unknown(self):
        self.assertEqual(sync.funding_for_trade(episode(), [bill(), bill()], coverage(), 100)["amount"], "-0.25")
        result = sync.funding_for_trade(episode(), [bill(), bill(pnl="-99")], coverage(), 100)
        self.assertIsNone(result["amount"])
        self.assertEqual(result["duplicateConflicts"], ["funding-1"])

    def test_unknown_funding_type_currency_amount_or_time_does_not_become_zero(self):
        for row in [bill(subType="other"), bill(ccy="BTC"), bill(pnl=None), bill(pnl="NaN"), bill(ts=None)]:
            with self.subTest(row=row):
                result = sync.funding_for_trade(episode(), [row], coverage(), 100)
                self.assertIsNone(result["amount"])
                self.assertFalse(result["allCostsKnown"])

    def test_funding_at_exact_position_boundary_is_kept_ambiguous(self):
        for ts in ("20", "60"):
            result = sync.funding_for_trade(episode(), [bill(ts=ts)], coverage(), 100)
            self.assertTrue(result["boundaryAmbiguous"])
            self.assertIsNone(result["amount"])

    def test_account_pagination_records_terminal_page_evidence(self):
        class Client:
            def __init__(self):
                self.calls = []

            def get(self, path, params):
                self.calls.append((path, copy.deepcopy(params)))
                return {"data": [bill(), bill(billId="two")] if len(self.calls) == 1 else []}
        client = Client()
        rows, proof = sync.fetch_pages(client, "/readonly", {"limit": "2", "type": "8"})
        self.assertEqual(len(rows), 2)
        self.assertEqual(client.calls[1][1]["after"], "two")
        self.assertTrue(proof["complete"])
        self.assertTrue(proof["terminalShortPage"])

    def test_pagination_failure_does_not_certify_complete_coverage(self):
        class Client:
            def get(self, path, params):
                return {"data": [bill()]}
        _, proof = sync.fetch_pages(Client(), "/readonly", {"limit": "1"}, max_pages=2)
        self.assertFalse(proof["complete"])

    def test_user_logic_and_exit_rationale_survive_new_exchange_facts(self):
        fresh = {"tradeId": "one", "values": {"initialSL": None, "slEvidence": None, "entryComposition": "single", "entry": "100"},
                 "events": [{"id": "exit", "kind": "exit", "quantity": "2", "executionTime": "actual-time"}],
                 "riskLegs": [{"id": "entry"}], "extensions": {}, "provenance": {}}
        old = {"tradeId": "one", "values": {"initialSL": "90", "slEvidence": "user", "entry": "999", "psychology": ["害怕少赚"]},
               "events": [{"id": "exit", "kind": "exit", "quantity": "99", "executionTime": "wrong", "reason": "反向力度防御"},
                          {"id": "warning", "kind": "warning", "signalTime": None}],
               "provenance": {"userTask": {"source": "user-task"}}, "extensions": {"future": {"kept": True}}}
        untouched = copy.deepcopy(fresh)
        result = sync.merge_annotations(fresh, old)
        self.assertEqual(result["values"]["entry"], "100")
        self.assertEqual(result["values"]["initialSL"], "90")
        self.assertEqual(result["values"]["psychology"], ["害怕少赚"])
        execution = next(e for e in result["events"] if e["kind"] == "exit")
        self.assertEqual(execution["quantity"], "2")
        self.assertEqual(execution["executionTime"], "actual-time")
        self.assertEqual(execution["reason"], "反向力度防御")
        self.assertIsNone(result["events"][0]["signalTime"])
        self.assertEqual(result["extensions"]["future"], {"kept": True})
        self.assertEqual(fresh, untouched)

    def test_annotation_merge_requires_exact_trade_id(self):
        with self.assertRaises(ValueError):
            sync.merge_annotations({"tradeId": "one"}, {"tradeId": "two"})

    def test_document_join_requires_explicit_trade_id_not_just_a_date_or_symbol(self):
        raw = {"paragraphs": [{"text": "1｜CL/USDT Long｜2026年12月7日"},
                               {"text": "OKX-CL-USDT-SWAP-1796598595451 source text"}]}
        matches, pending = sync.document_evidence(raw)
        self.assertEqual(list(matches), ["OKX-CL-USDT-SWAP-1796598595451"])
        self.assertEqual(len(pending), 1)

    def test_audited_original_paragraph_matches_restore_explicit_review_fields(self):
        reason = "【Entry Reason】等待明确反应后回调，在已经记录的信号最高点入场，完整保留理由。"
        rating = "【评级】Good Win；依据为已记录的原始计划和明确执行条件，不根据最终盈亏推断。"
        management = "【Trade Management】当时收到风险警告后等待，没有逐笔说明，不能把这段自动绑成某次退出原因。"
        audit = {"doc": {"doc_trade_id": "audited-doc", "rating": "Good Win", "evidence": [{"text": s} for s in (reason, rating, management)]}}
        latest = {"documentId": "document", "paragraphs": [{"text": s, "startIndex": i, "endIndex": i + len(s)} for i, s in enumerate((reason, rating, management))]}
        base = {"values": {}, "events": [{"id": "exit", "reason": None}], "provenance": {}}
        result = sync.audited_document_fields(base, audit, latest)
        self.assertEqual(result["values"]["thesis"], reason)
        self.assertEqual(result["values"]["quality"], "Good Win")
        self.assertEqual(result["values"]["qualityBasis"], rating)
        self.assertEqual(result["values"]["reviewState"], "reviewed")
        self.assertEqual(result["values"]["managementNotes"], management)
        self.assertIsNone(result["events"][0]["reason"])
        self.assertEqual(result["provenance"]["fieldSources"]["quality"]["auditedDocTradeId"], "audited-doc")
        self.assertEqual(result["provenance"]["fieldSources"]["reviewState"]["source"], "google_doc_audited_exact_paragraph")

    def test_duplicate_or_merely_similar_doc_text_cannot_restore_a_rating(self):
        text = "【评级】Good Win；该原文足够长但重复出现，无法确定应该绑定哪一笔交易。"
        audit = {"doc": {"rating": "Good Win", "evidence": [{"text": text}]}}
        base = {"values": {}, "provenance": {}}
        for paragraphs in ([{"text": text}, {"text": text}], [{"text": text + "修改"}]):
            result = sync.audited_document_fields(base, audit, {"paragraphs": paragraphs})
            self.assertNotIn("quality", result["values"])
            self.assertNotIn("reviewState", result["values"])

    def test_explicit_user_clear_still_wins_over_document_restoration(self):
        fresh = {
            "tradeId": "one",
            "values": {"quality": "Good Win", "reviewState": "reviewed"},
            "events": [], "riskLegs": [], "targets": [], "extensions": {},
            "provenance": {"fieldSources": {"reviewState": {"source": "google_doc_audited_exact_paragraph"}}},
        }
        previous = {"tradeId": "one", "values": {"quality": None}, "events": [], "provenance": {"userEditedKeys": ["quality"]}}
        cleared = sync.merge_annotations(fresh, previous)
        self.assertIsNone(cleared["values"]["quality"])
        self.assertIsNone(cleared["values"]["reviewState"])
        override = {"tradeId": "one", "values": {"reviewState": "draft"}, "events": [], "provenance": {"userEditedKeys": ["reviewState"]}}
        overridden = sync.merge_annotations(fresh, override)
        self.assertEqual(overridden["values"]["reviewState"], "draft")

    def test_recent_account_cache_has_a_fifteen_minute_boundary(self):
        self.assertTrue(sync.recently_queried("2026-12-11T03:39:00Z", sync.parse_ms("2026-12-11T03:53:00Z")))
        self.assertFalse(sync.recently_queried("2026-12-11T03:39:00Z", sync.parse_ms("2026-12-11T03:54:00Z")))

    def test_null_historical_annotation_does_not_erase_current_user_case(self):
        base = {"tradeId": "one", "values": {}, "events": [{"id": "exit", "kind": "exit", "reason": "反向力度防御", "preplannedPercent": "no", "intentionalRemainder": "yes"}], "riskLegs": [], "targets": [], "extensions": {}, "provenance": {}}
        old = {"tradeId": "one", "values": {}, "events": [{"id": "exit", "reason": None, "preplannedPercent": None, "intentionalRemainder": None}], "provenance": {}}
        result = sync.merge_annotations(base, old)["events"][0]
        self.assertEqual(result["reason"], "反向力度防御")
        self.assertEqual(result["preplannedPercent"], "no")
        self.assertEqual(result["intentionalRemainder"], "yes")
        old["events"][0].update(reason="", userEditedKeys=["reason"])
        self.assertEqual(sync.merge_annotations(base, old)["events"][0]["reason"], "")

    def test_current_document_fields_survive_when_optional_doc_snapshot_is_missing(self):
        fresh = {"tradeId": "one", "values": {}, "events": [], "riskLegs": [], "targets": [], "extensions": {}, "provenance": {}}
        previous = {
            "tradeId": "one",
            "values": {"quality": "Good Win", "reviewState": "reviewed"},
            "events": [],
            "provenance": {"fieldSources": {
                "quality": {"source": "google_doc_audited_exact_paragraph"},
                "reviewState": {"source": "google_doc_audited_exact_paragraph"},
            }},
        }
        merged = sync.merge_annotations(fresh, previous)
        self.assertEqual(merged["values"]["quality"], "Good Win")
        self.assertEqual(merged["values"]["reviewState"], "reviewed")

    def test_okx_algo_order_status_maps_to_order_evidence(self):
        builder = sync.module_at("build_review_imports_under_test", Path(__file__).resolve().parents[1] / "scripts/build_review_imports.py")
        self.assertEqual(builder.evidence("okx_algo_order", 100), "order")

    def test_missing_contract_is_fetched_with_exact_public_instrument_identity(self):
        row = {"instId": "NEW-USDT-SWAP", "ctVal": "0.1", "ctMult": "1", "ctType": "linear", "lotSz": "1"}
        calls = []
        def fetch(path, params):
            calls.append((path, params))
            return [row], "official-public-url"
        resolved, cached, report = sync.resolve_metadata([], [], [row["instId"]], fetch)
        self.assertEqual(resolved[row["instId"]], row)
        self.assertEqual(cached, [row])
        self.assertEqual(calls, [("/api/v5/public/instruments", {"instType": "SWAP", "instId": row["instId"]})])
        self.assertEqual(report["missing"], [])

    def test_cached_contract_avoids_fetch_and_changed_specs_preserve_both_sources(self):
        row = {"instId": "CL-USDT-SWAP", "ctVal": "0.1", "ctMult": "1", "ctType": "linear", "lotSz": "1"}
        def forbidden(*args):
            raise AssertionError("must not fetch cached metadata")
        self.assertEqual(sync.resolve_metadata([], [row], [row["instId"]], forbidden)[0][row["instId"]], row)
        resolved, _, report = sync.resolve_metadata([row], [{**row, "ctVal": "0.2"}], [row["instId"]], forbidden)
        self.assertEqual(resolved[row["instId"]]["ctVal"], "0.1")
        self.assertEqual(report["conflicts"][0]["cachedSnapshot"]["ctVal"], "0.2")

    def test_offline_missing_contract_stays_unknown_and_wrong_identity_is_rejected(self):
        self.assertEqual(sync.resolve_metadata([], [], ["NEW-USDT-SWAP"])[2]["missing"], ["NEW-USDT-SWAP"])
        result = sync.resolve_metadata([], [], ["NEW-USDT-SWAP"], lambda *args: ([{"instId": "WRONG", "ctVal": "1", "ctMult": "1"}], "url"))
        self.assertEqual(result[0], {})
        self.assertEqual(len(result[2]["errors"]), 1)

    def test_market_price_tail_and_requested_asof_do_not_shrink_to_mark_coverage(self):
        start, end = 1800000, 1980000
        prices = [(t, 100, 110, 90, 100, 60000) for t in range(start, end, 60000)]
        marks = prices[:1]
        class Engine:
            @staticmethod
            def coverage(rows, begin, finish):
                last = rows[-1][0] + rows[-1][5] if rows else begin
                return [[last, finish]] if last < finish else []
        class Market:
            engine, roots = Engine(), []
            def price_rows(self, instrument):
                return prices
            def rows(self, instrument, kind):
                return marks
        trade = {"trade_id": "one", "instrument": "CL-USDT-SWAP", "entry_ms": start, "final_exit_ms": end}
        pack = sync.market_pack(Market(), trade, end, pre_roll=0)
        self.assertEqual(pack["priceRows"], prices)
        self.assertEqual(pack["asofMs"], end)
        self.assertEqual(pack["priceObservedThroughMs"], end)
        self.assertEqual(pack["markObservedThroughMs"], start + 60000)
        self.assertEqual(pack["gaps"]["mark"], [[start + 60000, end]])
        self.assertTrue(pack["complete"]["actualPrice"])
        self.assertFalse(pack["complete"]["actualMark"])
        # A finished 30-day pack must be byte-stable across later scheduler runs.
        # Otherwise unchanged binary history would add a new blob every run.
        self.assertEqual(sync.market_pack(Market(), trade, start + 31 * sync.DAY, pre_roll=0),
                         sync.market_pack(Market(), trade, start + 32 * sync.DAY, pre_roll=0))

    def test_merge_algo_orders_freezes_first_seen_and_records_revisions(self):
        t0, t1, t2 = 1796913187971, 1796914000000, 1796915000000
        # Live order already edited before first capture (uTime > cTime)
        edited_live = {
            "algoId": "A1", "instId": "XAU-USDT-SWAP", "ordType": "oco", "side": "buy",
            "state": "live", "sz": "30", "tpTriggerPx": "3644.8", "slTriggerPx": "3751",
            "cTime": str(t0), "uTime": str(t1), "triggerTime": ""
        }
        # Fresh live order untouched when first captured (uTime == cTime)
        fresh = {
            "algoId": "A2", "instId": "EWY-USDT-SWAP", "ordType": "oco", "side": "buy",
            "state": "live", "sz": "0.31", "tpTriggerPx": "141", "slTriggerPx": "152",
            "cTime": str(t0), "uTime": str(t0), "triggerTime": ""
        }
        cache = sync.merge_algo_orders({}, [edited_live, fresh], "2026-12-12T00:00:00Z")
        self.assertTrue(cache["A1"]["firstSeen"]["modifiedBeforeFirstSeen"])
        self.assertFalse(cache["A2"]["firstSeen"]["modifiedBeforeFirstSeen"])

        # Subsequent modification on A2 updates latest & revisions, NEVER overwriting firstSeen
        modified_a2 = {**fresh, "tpTriggerPx": "139.5", "slTriggerPx": "151", "uTime": str(t2), "state": "effective", "triggerTime": str(t2)}
        cache = sync.merge_algo_orders(cache, [modified_a2], "2026-12-12T00:30:00Z")
        self.assertEqual(cache["A2"]["firstSeen"]["tpTriggerPx"], "141")
        self.assertEqual(cache["A2"]["firstSeen"]["slTriggerPx"], "152")
        self.assertEqual(cache["A2"]["latest"]["tpTriggerPx"], "139.5")
        self.assertEqual(cache["A2"]["latest"]["state"], "effective")
        self.assertEqual(len(cache["A2"]["revisions"]), 2)

    def test_match_candidate_plan_orders_filters_and_sorts_by_instrument_side_and_window(self):
        t0 = 1796913187971
        algo_cache = sync.merge_algo_orders({}, [
            {"algoId": "B2", "instId": "EWY-USDT-SWAP", "ordType": "conditional", "side": "buy", "state": "effective", "sz": "0.33", "tpTriggerPx": "145.98", "slTriggerPx": "", "cTime": str(t0 + 3000000), "uTime": str(t0 + 3000000), "triggerTime": str(t0 + 5000000)},
            {"algoId": "B1", "instId": "EWY-USDT-SWAP", "ordType": "oco", "side": "buy", "state": "canceled", "sz": "0.31", "tpTriggerPx": "141", "slTriggerPx": "152", "cTime": str(t0), "uTime": str(t0 + 10000), "triggerTime": ""},
            {"algoId": "WRONG_SIDE", "instId": "EWY-USDT-SWAP", "ordType": "oco", "side": "sell", "state": "canceled", "sz": "0.3", "tpTriggerPx": "160", "slTriggerPx": "140", "cTime": str(t0), "uTime": str(t0), "triggerTime": ""},
            {"algoId": "OTHER_INST", "instId": "BTC-USDT-SWAP", "ordType": "oco", "side": "buy", "state": "live", "sz": "1", "tpTriggerPx": "50000", "slTriggerPx": "55000", "cTime": str(t0), "uTime": str(t0), "triggerTime": ""},
            {"algoId": "OUT_WINDOW", "instId": "EWY-USDT-SWAP", "ordType": "oco", "side": "buy", "state": "live", "sz": "1", "tpTriggerPx": "130", "slTriggerPx": "160", "cTime": str(t0 - 120000), "uTime": str(t0 - 120000), "triggerTime": ""},
        ], "2026-12-12T00:00:00Z")
        trade = {"instrument": "EWY-USDT-SWAP", "side": "Short", "entry_ms": t0, "final_exit_ms": t0 + 35000000}
        candidates = sync.match_candidate_plan_orders(trade, algo_cache, t0 + 36000000)
        self.assertEqual([c["algoId"] for c in candidates], ["B1", "B2"])
        self.assertTrue(candidates[0]["isAtEntry"])
        self.assertFalse(candidates[1]["isAtEntry"])
        self.assertEqual(candidates[0]["initialSl"], "152")
        self.assertEqual(candidates[0]["initialTp"], "141")


if __name__ == "__main__":
    unittest.main()
