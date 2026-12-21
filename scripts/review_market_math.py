"""Conservative OHLC excursion research. UTC milliseconds; unknown is None.

Candles are (timestamp, open, high, low, close, duration_ms). Boundary
bars provide bounds, never invented intrabar chronology. No trading APIs.
"""
from decimal import Decimal, ROUND_DOWN
from fractions import Fraction
import math

LEVELS=(1,1.5,2,3,4,5,6,8,10)
EXACT={'recorded','confirmed','order_screenshot_recorded','okx_algo_order'}

def validate_candles(candles):
    seen={};errors=[]
    for c in candles:
        ts,o,h,l,cl,step=c
        if not all(math.isfinite(v) for v in (ts,o,h,l,cl,step)) or step<=0 or min(o,h,l,cl)<=0 or l>min(o,cl) or h<max(o,cl) or l>h:
            errors.append({'ts':ts,'error':'invalid_ohlc'});continue
        if ts in seen and seen[ts]!=c:errors.append({'ts':ts,'error':'conflicting_duplicate'})
        seen[ts]=c
    return sorted(seen.values()),errors

def coverage(candles,start,end):
    cursor=start;gaps=[]
    for ts,*rest in candles:
        step=rest[-1]
        if ts+step<=start or ts>=end:continue
        if ts>cursor:gaps.append([cursor,min(ts,end)])
        cursor=max(cursor,ts+step)
    if cursor<end:gaps.append([cursor,end])
    return gaps

def excursion(candles,start,end,entry,sl,direction,observed_prices=()):
    if end<=start:return {'status':'invalid_window','mfe_r':None,'mae_r':None,'touches':{str(r):None for r in LEVELS}}
    selected=[c for c in candles if c[0]<end and c[0]+c[5]>start]
    inside=[c for c in selected if c[0]>=start and c[0]+c[5]<=end]
    known=[entry]+list(observed_prices)
    lower_high=max(known+[c[2] for c in inside]);lower_low=min(known+[c[3] for c in inside])
    upper_high=max(known+[c[2] for c in selected]);upper_low=min(known+[c[3] for c in selected])
    gaps=coverage(selected,start,end)
    long=direction=='Long';risk=abs(entry-sl) if sl is not None else None
    if risk==0 or (risk and ((long and sl>=entry) or (not long and sl<=entry))):risk=None
    favorable_low=max(0,(lower_high-entry) if long else (entry-lower_low))
    favorable_high=max(0,(upper_high-entry) if long else (entry-upper_low)) if not gaps else None
    adverse_low=max(0,(entry-lower_low) if long else (lower_high-entry))
    adverse_high=max(0,(entry-upper_low) if long else (upper_high-entry)) if not gaps else None
    def bounds(a,b):return [a/risk,b/risk if b is not None else None] if risk else [None,None]
    mf,ma=bounds(favorable_low,favorable_high),bounds(adverse_low,adverse_high)
    exact=lambda b:b[0] if b[0] is not None and b[1] is not None and abs(b[0]-b[1])<1e-10 else None
    touches={str(r):(True if mf[0] is not None and mf[0]>=r else False if mf[1] is not None and mf[1]<r else None) for r in LEVELS}
    return {'status':'complete' if not gaps else 'incomplete','gaps':gaps,'bars':len(selected),'mfe_price_bounds':[favorable_low,favorable_high],
            'mae_price_bounds':[adverse_low,adverse_high],'mfe_r_bounds':mf,'mae_r_bounds':ma,'mfe_r':exact(mf),'mae_r':exact(ma),
            'touches':touches,'risk_distance':risk,'high_bounds':[lower_high,upper_high if not gaps else None],
            'low_bounds':[lower_low,upper_low if not gaps else None]}

def fixed_plan(candles,start,end,entry,sl,tp,direction,partial_r=None,fraction=0,quantity=None,lot_size=None):
    out={'status':'unknown','gross_r':None,'net_r':None,'reason':None,'touches':{str(r):None for r in LEVELS}}
    long=direction=='Long';sgn=1 if long else -1
    if sl is None or tp is None:return dict(out,reason='missing_original_sl_or_tp')
    d=abs(entry-sl)
    if d<=0 or sgn*(entry-sl)<=0 or sgn*(tp-entry)<=0:return dict(out,reason='invalid_original_plan')
    rr=sgn*(tp-entry)/d
    partial_disabled=partial_r is not None and rr<partial_r
    if partial_disabled:partial_r=None;fraction=0
    if quantity is not None and lot_size is not None:
        q=Decimal(str(quantity));lot=Decimal(str(lot_size));f=Fraction(fraction).limit_denominator(1000000)
        part=(q*Decimal(f.numerator)/Decimal(f.denominator)/lot).to_integral_value(rounding=ROUND_DOWN)*lot
        if partial_r is not None and (part<=0 or q-part<lot):return dict(out,reason='partial_not_executable_at_lot_size')
        fraction=float(part/q) if q else 0
    remaining=1.;gross=0.;fills=[];touched=set();last=start;peak_low=peak_high=0.
    target=entry+sgn*(partial_r or 0)*d
    def projected_equity(favorable_r):
        if partial_r is not None and remaining==1 and favorable_r>=partial_r:
            return gross+fraction*partial_r+(remaining-fraction)*favorable_r
        return gross+remaining*favorable_r
    def finished(status,**extra):
        lo=max(peak_low,gross);hi=max(peak_high,gross)
        return dict(out,status=status,gross_r=gross,fills=list(fills),partial_fraction=fraction,
                    partial_disabled_beyond_original_tp=partial_disabled,
                    equity_peak_gross_r_bounds=[lo,hi],giveback_gross_r_bounds=[max(0,lo-gross),max(0,hi-gross)],**extra)
    for ts,o,h,l,c,step in candles:
        if ts+step<=start or ts>=end:continue
        if ts>last:return dict(out,reason='missing_market_interval',gap=[last,ts])
        fav=(h-entry)/d if long else (entry-l)/d
        stop=(l<=sl if long else h>=sl); take=(h>=tp if long else l<=tp)
        partial=partial_r is not None and remaining==1 and (h>=target if long else l<=target)
        if ts<start or ts+step>end:
            if stop or take or partial:return dict(out,reason='boundary_bar_event',ambiguous_bar=ts)
            peak_high=max(peak_high,projected_equity(min(fav,rr)))
            last=max(last,ts+step);continue
        # A gap at candle open has known ordering; do not give target fills at
        # a better price than the limit. Stops may slip to an adverse open.
        stop_open=(o<=sl if long else o>=sl)
        take_open=(o>=tp if long else o<=tp)
        partial_open=partial_r is not None and remaining==1 and (o>=target if long else o<=target)
        if stop_open:
            fills.append({'ts':ts,'price':o,'fraction':remaining,'kind':'stop_gap'});gross+=remaining*sgn*(o-entry)/d
            return finished('sl',end_ms=ts,touches={str(r):r in touched for r in LEVELS})
        if take_open:
            if partial_r is not None and remaining==1:
                fills.append({'ts':ts,'price':target,'fraction':fraction,'kind':'partial'});gross+=fraction*partial_r;remaining-=fraction
            fills.append({'ts':ts,'price':tp,'fraction':remaining,'kind':'tp'});gross+=remaining*rr
            touched.update(r for r in LEVELS if r<=rr)
            return finished('tp',end_ms=ts,touches={str(r):r in touched for r in LEVELS})
        if partial_open:
            fills.append({'ts':ts,'price':target,'fraction':fraction,'kind':'partial'});gross+=fraction*partial_r;remaining-=fraction;partial=False
            touched.update(r for r in LEVELS if r<=partial_r)
        if stop and (take or partial):return dict(out,reason='intrabar_order_unknown',ambiguous_bar=ts)
        peak_low=max(peak_low,gross+remaining*sgn*(o-entry)/d)
        peak_high=max(peak_high,projected_equity(min(fav,rr)))
        if not stop:peak_low=max(peak_low,projected_equity(min(fav,rr)))
        if stop:
            # A stop and a new favorable threshold within the same bar have
            # unknown order, even if that threshold is not a take-profit.
            fills.append({'ts':ts,'price':sl,'fraction':remaining,'kind':'sl'});gross-=remaining
            return finished('sl',end_ms=ts+step,touches={str(r):(True if r in touched else None if fav>=r else False) for r in LEVELS},terminal_bar=ts)
        if partial:
            fills.append({'ts':ts,'price':target,'fraction':fraction,'kind':'partial'});gross+=fraction*partial_r;remaining-=fraction
        touched.update(r for r in LEVELS if r<=min(fav,rr))
        if take:
            fills.append({'ts':ts,'price':tp,'fraction':remaining,'kind':'tp'});gross+=remaining*rr
            return finished('tp',end_ms=ts+step,touches={str(r):r in touched for r in LEVELS},terminal_bar=ts)
        last=max(last,ts+step)
    if last<end:return dict(out,reason='missing_market_tail')
    return dict(out,status='right_censored',reason='research_horizon_or_asof',fills=fills,realized_gross_r=gross,end_ms=end,
                touches={str(r):True if r in touched else None for r in LEVELS},partial_fraction=fraction)

def summarize_touch(records):
    result=[]
    for r in LEVELS:
        eligible=[x for x in records if x.get('planned_rr') is not None and x['planned_rr']>=r and x.get('strict_r')]
        vals=[x['touches'].get(str(r)) for x in eligible]
        yes=sum(v is True for v in vals);no=sum(v is False for v in vals)
        excluded=sum(x.get('planned_rr') is not None and x.get('strict_r') and x['planned_rr']<r for x in records)
        unknown_eligibility=len(records)-len(vals)-excluded
        result.append({'target_r':r,'confirmed_hit':yes,'confirmed_miss':no,'unknown':len(vals)-yes-no+unknown_eligibility,
                       'unknown_touch_with_eligible_plan':len(vals)-yes-no,'unknown_eligibility':unknown_eligibility,'effective_n':yes+no,
                       'hit_rate':yes/(yes+no) if yes+no else None,'eligible_n':len(vals),'excluded_original_tp_below_target':excluded})
    return result


def account_peaks(t,rows,sl,asof_ms):
    """Mark actual remaining contracts segment by segment, no final-size hindsight.

    Returns lower/upper bounds for unrealized and realized+unrealized equity
    before funding. Contract value is verified from public metadata and fills.
    """
    meta=t.get('contract_metadata') or {};ct=float(meta.get('ctVal') or 0)
    if not ct:return {'status':'missing_contract_value'}
    start=t['entry_ms'];end=t['strategy_exit_ms'] or min(asof_ms//60000*60000,asof_ms)
    events=[]
    for typ,key in [('entry','entries'),('exit','exits')]:
        for f in t[key]:
            ts=int(f.get('fillTime') or f['ts'])
            if ts<=end:events.append((ts,typ,float(f['allocated_size']),float(f['fillPx']),float(f.get('fee') or 0),float(f.get('fillPnl') or 0)))
    events.sort(key=lambda e:(e[0],e[1]))
    qty=0.;cost=0.;realized=0.;fees=0.;unlo=unhi=0.;eqlo=eqhi=0.;unknown=False
    sign=1 if t['side']=='Long' else -1
    for i,(ts,kind,q,px,fee,pnl) in enumerate(events):
        if kind=='entry':cost+=q*px;qty+=q
        else:
            if qty:cost-=cost/qty*q
            qty-=q;realized+=pnl
        fees+=fee
        nxt=events[i+1][0] if i+1<len(events) else end
        if qty<=1e-10:
            eqlo=max(eqlo,realized+fees);eqhi=max(eqhi,realized+fees);continue
        if nxt<=ts:continue
        avg=cost/qty
        selected=[c for c in rows if c[0]<nxt and c[0]+c[5]>ts]
        # Cost is an accounting basis, not an observed mark. A remaining
        # position can stay underwater for this entire segment after a trim.
        observed=[]
        for c in selected:
            if c[0]>=ts:observed.append(c[1])
            if c[0]+c[5]<=nxt:observed.append(c[4])
            if c[0]>=ts and c[0]+c[5]<=nxt:observed.append(c[2] if sign>0 else c[3])
        if observed:
            favorable=max(observed) if sign>0 else min(observed)
            a=sign*(favorable-avg)*qty*ct
            unlo=max(unlo,a);eqlo=max(eqlo,realized+fees+a)
        if coverage(selected,ts,nxt):unknown=True
        elif selected:
            favorable=max(c[2] for c in selected) if sign>0 else min(c[3] for c in selected)
            b=sign*(favorable-avg)*qty*ct
            unhi=max(unhi,b);eqhi=max(eqhi,realized+fees+b)
    orders={f.get('ordId') for f in t['entries']}
    risk=abs(t['entry_reference']-sl)*sum(float(f['allocated_size']) for f in t['entries'])*ct if sl is not None and len(orders)==1 else None
    # Giveback uses equity at the SAME strategy window end. Residual cleanup
    # days later belongs in final actual PnL, never in this subtraction.
    end_lo=end_hi=realized+fees
    if qty>1e-10:
        ending=next((c for c in reversed(rows) if c[0]<=end<c[0]+c[5]),None)
        if ending:
            marks=[ending[1],ending[1]] if ending[0]==end else [ending[3],ending[2]]
            vals=[realized+fees+sign*(p-cost/qty)*qty*ct for p in marks]
            end_lo,end_hi=min(vals),max(vals)
        else:end_lo=end_hi=None
    # The endpoint is part of this same window, including any residual value.
    if end_lo is not None:
        eqlo=max(eqlo,end_lo);eqhi=max(eqhi,end_hi)
    giveback=[max(0,eqlo-end_hi),max(0,eqhi-end_lo) if not unknown else None] if end_lo is not None else [None,None]
    return {'status':'bounded' if not unknown else 'partial','unrealized_peak_usdt_bounds':[unlo,None if unknown else unhi],
            'equity_peak_excluding_funding_usdt_bounds':[eqlo,None if unknown else eqhi],
            'initial_risk_usdt':risk,'unrealized_peak_r_bounds':[unlo/risk,None if unknown else unhi/risk] if risk else [None,None],
            'strategy_end_equity_excluding_funding_usdt_bounds':[end_lo,end_hi],
            'strategy_end_realized_excluding_funding_usdt':realized+fees,
            'strategy_end_remaining_contracts':max(0,qty),
            'giveback_excluding_funding_usdt_bounds':giveback,
            'valuation_source':'OKX history-mark-price-candles 1m; actual size timeline; bounded within event minutes',
            'funding_included':False,'risk_note':'R unavailable for multiple entry orders; no retrospective final quantity risk assumption'}
