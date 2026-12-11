"""Execution identity and public same-contract market data for excursion research."""
from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from decimal import Decimal
from pathlib import Path

from review_market_math import coverage, validate_candles


def execution_episodes(fills: list[dict], *, assume_flat_at_start: bool = False) -> list[dict]:
    """Rebuild net positions; preserve order identity, reversals, and fee slices."""
    if not assume_flat_at_start:
        raise ValueError('Initial inventory unknown: provide an explicit archive-start flat assumption or a complete flat-start archive')
    unique = {}
    for f in fills:
        if f.get('posSide', 'net') != 'net' or f.get('feeCcy', 'USDT') != 'USDT':
            raise ValueError('Only evidenced net-mode USDT fees are supported')
        key = str(f.get('billId') or '')
        if not key:
            raise ValueError('A stable billId is required')
        if key in unique and unique[key] != f:
            raise ValueError('Conflicting duplicate billId: ' + key)
        unique[key] = f
    groups = defaultdict(list)
    for f in unique.values():
        groups[f['instId']].append(f)
    result = []
    for instrument, group in groups.items():
        position = Decimal(0)
        current = None
        ordered = sorted(group, key=lambda f: (int(f.get('fillTime') or f['ts']), int(f['ts']), str(f['billId'])))
        for f in ordered:
            quantity = Decimal(f['fillSz'])
            if quantity <= 0 or Decimal(f['fillPx']) <= 0 or f['side'] not in ('buy', 'sell'):
                raise ValueError('Invalid execution: ' + str(f['billId']))
            sign = 1 if f['side'] == 'buy' else -1
            closing = min(abs(position), quantity) if position * sign < 0 else Decimal(0)
            if closing:
                part = dict(f, allocated_size=str(closing), fee=str(Decimal(f['fee']) * closing / quantity))
                current['exits'].append(part)
                position += closing * sign
                if position == 0:
                    current['closed'] = True
                    current = None
            opening = quantity - closing
            if opening:
                if not closing and Decimal(f.get('fillPnl') or '0') != 0:
                    raise ValueError('Orphan realized PnL without closing inventory: ' + str(f['billId']))
                if current is None:
                    current = {'trade_id': f"OKX-{instrument}-{f['ts']}", 'instrument': instrument,
                               'side': 'Long' if sign > 0 else 'Short', 'entries': [], 'exits': [], 'closed': False}
                    result.append(current)
                part = dict(f, allocated_size=str(opening), fee=str(Decimal(f['fee']) * opening / quantity), fillPnl='0')
                current['entries'].append(part)
                position += opening * sign
    for t in result:
        entries, exits = t['entries'], t['exits']
        t['entry_ms'] = min(int(f.get('fillTime') or f['ts']) for f in entries)
        t['final_exit_ms'] = max((int(f.get('fillTime') or f['ts']) for f in exits), default=None) if t['closed'] else None
        first_order = entries[0]['ordId']
        first = [f for f in entries if f['ordId'] == first_order]
        def average(rows):
            return float(sum(Decimal(f['allocated_size']) * Decimal(f['fillPx']) for f in rows) / sum(Decimal(f['allocated_size']) for f in rows))
        t['entry_reference'] = average(first)
        t['entry_weighted'] = average(entries)
        t['multiple_entry_orders'] = len({f['ordId'] for f in entries}) > 1
        t['entry_initial'] = float(entries[0]['fillPx'])
        t['fees'] = str(sum(Decimal(f['fee']) for f in entries + exits))
        t['gross_realized_pnl'] = str(sum(Decimal(f['fillPnl']) for f in exits))
        t['net_excluding_funding'] = float(Decimal(t['fees']) + Decimal(t['gross_realized_pnl']))
    return sorted(result, key=lambda t: t['entry_ms'])


class PublicMarket:
    """No credentials, no private API routes, no exchange/instrument substitution."""
    def __init__(self, cache_root: Path, offline: bool = False):
        self.root = Path(cache_root)
        self.offline = offline
        self.errors = []
        self._memory = {}

    def request(self, path: str, params: dict) -> tuple[list, str]:
        if self.offline:
            raise RuntimeError('offline: missing cached public data')
        allowed = {'/api/v5/market/history-candles', '/api/v5/market/history-mark-price-candles', '/api/v5/public/instruments'}
        if path not in allowed:
            raise ValueError('Private or unsupported route')
        failures = []
        for host in ('openapi.okx.com', 'www.okx.com'):
            for attempt in range(2):
                url = 'https://' + host + path + '?' + urllib.parse.urlencode(params)
                try:
                    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
                    with urllib.request.urlopen(req, timeout=25) as response:
                        data = json.load(response)
                    if data.get('code') != '0':
                        raise ValueError(str(data.get('code')) + ': ' + str(data.get('msg')))
                    time.sleep(.15)
                    return data['data'], url
                except Exception as exc:
                    failures.append(str(exc))
                    time.sleep(.25 * (attempt + 1))
        raise RuntimeError('; '.join(failures))

    def folder(self, instrument: str, bar: str, kind: str) -> Path:
        if '/' in instrument or '..' in instrument or not instrument.endswith('-USDT-SWAP'):
            raise ValueError('Unsupported instrument identity')
        if bar not in ('1m', '1s') or kind not in ('last', 'mark') or (kind == 'mark' and bar != '1m'):
            raise ValueError('Unsupported candle specification')
        return self.root / ('market' if kind == 'last' else 'market_mark') / instrument / (bar if kind == 'last' else '')

    def raw(self, instrument: str, bar: str = '1m', kind: str = 'last') -> list[tuple]:
        key = (instrument, bar, kind)
        if key in self._memory:
            return self._memory[key]
        candles = {}
        for file in self.folder(instrument, bar, kind).glob('*.json'):
            payload = json.loads(file.read_text())
            if payload.get('instrument') != instrument or payload.get('bar', '1m') != bar:
                raise ValueError('Cached candle identity mismatch: ' + str(file))
            for r in payload.get('data', []):
                if r[-1] != '1':
                    continue
                c = (int(r[0]), *map(float, r[1:5]), 60000 if bar == '1m' else 1000)
                if c[0] in candles and candles[c[0]] != c:
                    raise ValueError('Conflicting cached OHLC: ' + str(file))
                candles[c[0]] = c
        rows, errors = validate_candles(candles.values())
        if errors:
            raise ValueError('Invalid cached OHLC: ' + str(errors[:3]))
        self._memory[key] = rows
        return rows

    def candles(self, instrument: str, start: int, end: int, bar: str = '1m', kind: str = 'last', refresh: bool = False) -> list[tuple]:
        step = 60000 if bar == '1m' else 1000
        begin, finish = start // step * step, (end // step + 1) * step
        rows = self.raw(instrument, bar, kind)
        gaps = coverage(rows, begin, finish)
        if refresh:
            gaps = [[begin, finish]]
        if gaps and not self.offline:
            folder = self.folder(instrument, bar, kind)
            folder.mkdir(parents=True, exist_ok=True)
            path = '/api/v5/market/history-candles' if kind == 'last' else '/api/v5/market/history-mark-price-candles'
            for low, high in gaps:
                cursor = high + 1
                while cursor > low:
                    try:
                        data, url = self.request(path, {'instId': instrument, 'bar': bar, 'after': cursor, 'limit': 300 if kind == 'last' else 100})
                        if not data:
                            raise ValueError('empty public history response')
                        oldest = min(int(r[0]) for r in data)
                        if oldest >= cursor:
                            raise ValueError('pagination did not advance')
                        payload = {'instrument': instrument, 'bar': bar, 'url': url, 'data': data}
                        file = folder / f'{cursor}.json'
                        file.write_text(json.dumps(payload))
                        cursor = oldest
                    except Exception as exc:
                        self.errors.append({'instrument': instrument, 'kind': kind, 'bar': bar, 'start': low, 'end': high, 'error': str(exc)})
                        break
            self._memory.pop((instrument, bar, kind), None)
            rows = self.raw(instrument, bar, kind)
        return [c for c in rows if c[0] < end and c[0] + c[5] > start]

    def combined(self, instrument: str, start: int, end: int, refresh: bool = False) -> list[tuple]:
        rows = {c[0]: c for c in self.candles(instrument, start, end, refresh=refresh)}
        seconds = defaultdict(list)
        for c in self.raw(instrument, '1s'):
            if c[0] < end and c[0] + 1000 > start - 60000:
                seconds[c[0] // 60000 * 60000].append(c)
        for minute, group in seconds.items():
            # Need the full minute, including the part outside the window.
            complete = [c for c in self.raw(instrument, '1s') if minute <= c[0] < minute + 60000]
            if len(complete) == 60:
                rows.pop(minute, None)
                rows.update({c[0]: c for c in complete})
        return sorted(c for c in rows.values() if c[0] < end and c[0] + c[5] > start)

    def import_candles(self, file: Path) -> int:
        p = json.loads(Path(file).read_text())
        instrument, bar, kind = p['instrument'], p['bar'], p['kind']
        source = urllib.parse.urlparse(p['source_url'])
        expected = '/api/v5/market/history-candles' if kind == 'last' else '/api/v5/market/history-mark-price-candles'
        if source.scheme != 'https' or source.hostname not in {'openapi.okx.com', 'www.okx.com', 'us.okx.com', 'eea.okx.com'} or source.path != expected:
            raise ValueError('Supplement requires official same-contract source provenance')
        params = urllib.parse.parse_qs(source.query)
        if params.get('instId') != [instrument] or params.get('bar', ['1m']) != [bar]:
            raise ValueError('Source URL contract/bar mismatch')
        folder = self.folder(instrument, bar, kind)
        rows, errors = validate_candles([(int(r[0]), *map(float, r[1:5]), 60000 if bar == '1m' else 1000) for r in p['data'] if r[-1] == '1'])
        if errors or not rows:
            raise ValueError('Invalid or empty candle supplement')
        existing = {c[0]: c for c in self.raw(instrument, bar, kind)}
        if any(c[0] in existing and existing[c[0]] != c for c in rows):
            raise ValueError('Candle supplement conflicts with existing evidence')
        folder.mkdir(parents=True, exist_ok=True)
        import hashlib
        digest = hashlib.sha256(Path(file).read_bytes()).hexdigest()[:16]
        (folder / f'import-{digest}.json').write_text(json.dumps(dict(p, url=p['source_url'])))
        self._memory.pop((instrument, bar, kind), None)
        self.raw(instrument, bar, kind)  # Reject conflicts before any result is used.
        return len(rows)
