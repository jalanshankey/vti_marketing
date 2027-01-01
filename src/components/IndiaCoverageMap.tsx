import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { useMis } from '../context/MisContext';
import { calcProjectOpportunities, formatCr, getAssumptions, isProjectCounted } from '../shared/calculations';

const INDIA_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand',
  'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const STATE_COORDS: Record<string, [number, number]> = {
  'Andhra Pradesh': [15.91, 79.74],
  'Arunachal Pradesh': [28.22, 94.73],
  Assam: [26.2, 92.94],
  Bihar: [25.09, 85.31],
  Chhattisgarh: [21.28, 81.87],
  Delhi: [28.7, 77.1],
  Goa: [15.3, 74.12],
  Gujarat: [22.26, 71.19],
  Haryana: [29.06, 76.09],
  'Himachal Pradesh': [31.1, 77.17],
  'Jammu & Kashmir': [33.78, 76.58],
  Jharkhand: [23.61, 85.28],
  Karnataka: [15.32, 75.71],
  Kerala: [10.85, 76.27],
  'Madhya Pradesh': [22.97, 78.66],
  Maharashtra: [19.75, 75.71],
  Manipur: [24.66, 93.91],
  Meghalaya: [25.47, 91.37],
  Mizoram: [23.16, 92.94],
  Nagaland: [26.16, 94.56],
  Odisha: [20.95, 85.1],
  Punjab: [31.15, 75.34],
  Rajasthan: [27.02, 74.22],
  Sikkim: [27.53, 88.51],
  'Tamil Nadu': [11.13, 78.66],
  Telangana: [18.11, 79.02],
  Tripura: [23.94, 91.99],
  'Uttar Pradesh': [26.85, 80.95],
  Uttarakhand: [30.07, 79.02],
  'West Bengal': [22.99, 87.85],
};

export const IndiaCoverageMap: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { db, setRoute } = useMis();
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);

  const [selectedState, setSelectedState] = useState<string>('Odisha');
  const [coverageFilter, setCoverageFilter] = useState<'all' | 'covered' | 'prospects' | 'gap'>('all');
  const [geoFailed, setGeoFailed] = useState(false);

  const assumptions = useMemo(() => getAssumptions(db.Assumptions), [db.Assumptions]);

  const stateStats = useMemo(() => {
    const map = new Map<
      string,
      {
        state: string;
        dealers: typeof db.Dealers;
        prospects: typeof db.Prospects;
        projects: typeof db.Projects;
        visits: typeof db.Travel_Plans;
        pipelineCr: number;
      }
    >();
    INDIA_STATES.forEach((st) =>
      map.set(st, { state: st, dealers: [], prospects: [], projects: [], visits: [], pipelineCr: 0 })
    );

    db.Dealers.forEach((d) => {
      const targetStates =
        d.companyName.toLowerCase().includes('ajisco')
          ? ['Madhya Pradesh', 'Chhattisgarh']
          : [d.state];
      targetStates.forEach((st) => {
        const entry = map.get(st);
        if (entry && !entry.dealers.some((x) => x.id === d.id)) entry.dealers.push(d);
      });
    });

    db.Prospects.forEach((p) => {
      const entry = map.get(p.state);
      if (entry) entry.prospects.push(p);
    });

    db.Projects.filter(isProjectCounted).forEach((p) => {
      const parts = (p.state || '').split('/').map((s) => s.trim());
      parts.forEach((st) => {
        const entry = map.get(st);
        if (entry) {
          entry.projects.push(p);
          entry.pipelineCr += (p.projectValueCr || 0) / Math.max(1, parts.length);
        }
      });
    });

    db.Travel_Plans.forEach((t) => {
      const entry = map.get(t.state);
      if (entry) entry.visits.push(t);
    });

    return map;
  }, [db.Dealers, db.Projects, db.Prospects, db.Travel_Plans]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const m = L.map(mapElRef.current, { scrollWheelZoom: false }).setView([22.5, 79.0], 4.5);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 18,
    }).addTo(m);
    const layer = L.layerGroup().addTo(m);
    mapRef.current = m;
    markerLayerRef.current = layer;

    fetch('https://raw.githubusercontent.com/geohacker/india/master/state/india_state.geojson')
      .then((r) => {
        if (!r.ok) throw new Error('GeoJSON unavailable');
        return r.json();
      })
      .then((geo) => {
        L.geoJSON(geo, {
          style: (feature) => {
            const props = (feature?.properties || {}) as Record<string, string>;
            const name = props.ST_NM || props.NAME_1 || props.name || '';
            const st = stateStats.get(name);
            const hasDealer = st && st.dealers.length > 0;
            const hasPros = st && st.prospects.length > 0;
            return {
              color: '#FFFFFF',
              weight: 1,
              fillColor: hasDealer ? '#2A7A68' : hasPros ? '#D9A441' : '#CBD5E1',
              fillOpacity: 0.72,
            };
          },
          onEachFeature: (feature, lyr) => {
            const props = (feature?.properties || {}) as Record<string, string>;
            const name = props.ST_NM || props.NAME_1 || props.name || '';
            lyr.bindTooltip(name);
            lyr.on('click', () => {
              if (stateStats.has(name)) setSelectedState(name);
            });
          },
        }).addTo(m);
      })
      .catch(() => setGeoFailed(true));

    return () => {
      m.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update interactive state markers (dealers, prospects, planned visits)
  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    group.clearLayers();
    INDIA_STATES.forEach((st) => {
      const coords = STATE_COORDS[st];
      const info = stateStats.get(st);
      if (!coords || !info) return;
      if (info.visits.length > 0) {
        const marker = L.circleMarker(coords, {
          radius: Math.min(12, 6 + info.visits.length * 1.5),
          color: '#0B1D34',
          fillColor: '#C8922E',
          fillOpacity: 0.9,
          weight: 2,
        }).bindTooltip(`${st}: ${info.visits.length} planned/logged visit(s)`);
        marker.on('click', () => setSelectedState(st));
        marker.addTo(group);
      } else if (info.dealers.length > 0) {
        const marker = L.circleMarker(coords, {
          radius: 6,
          color: '#FFFFFF',
          fillColor: '#0B1D34',
          fillOpacity: 0.85,
          weight: 1.5,
        }).bindTooltip(`${st}: ${info.dealers.length} existing dealer(s)`);
        marker.on('click', () => setSelectedState(st));
        marker.addTo(group);
      }
    });
  }, [stateStats]);

  const filteredStates = useMemo(() => {
    return INDIA_STATES.filter((st) => {
      const info = stateStats.get(st);
      if (!info) return false;
      if (coverageFilter === 'covered') return info.dealers.length > 0;
      if (coverageFilter === 'prospects') return info.dealers.length === 0 && info.prospects.length > 0;
      if (coverageFilter === 'gap') return info.dealers.length === 0;
      return true;
    });
  }, [coverageFilter, stateStats]);

  const active = stateStats.get(selectedState);
  const coveredCount = INDIA_STATES.filter((st) => (stateStats.get(st)?.dealers.length || 0) > 0).length;
  const prospectOnlyCount = INDIA_STATES.filter((st) => {
    const x = stateStats.get(st);
    return x && x.dealers.length === 0 && x.prospects.length > 0;
  }).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          {embedded ? (
            <h2 className="text-base font-bold text-[#0B1D34]">
              India Coverage Map &amp; Territory Register
            </h2>
          ) : (
            <h1 className="text-xl sm:text-2xl font-bold text-[#0B1D34]">
              India Coverage Map &amp; Territory Register
            </h1>
          )}
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Inspect state-wise dealers, prospects, active projects, and planned field visits.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#2A7A68]" /> Covered ({coveredCount})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#D9A441]" /> Prospects ({prospectOnlyCount})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#CBD5E1]" /> Open Gap
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-3 flex flex-col">
          <div ref={mapElRef} className="w-full h-[500px] rounded-lg overflow-hidden" />
          {geoFailed && (
            <div className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              State polygon overlay could not load from remote GeoJSON; markers and the state register remain fully interactive.
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col max-h-[540px]">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-[#0B1D34]">States</h3>
            <select
              value={coverageFilter}
              onChange={(e) => setCoverageFilter(e.target.value as typeof coverageFilter)}
              className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">All ({INDIA_STATES.length})</option>
              <option value="covered">Covered ({coveredCount})</option>
              <option value="prospects">Prospects ({prospectOnlyCount})</option>
              <option value="gap">Coverage gap</option>
            </select>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredStates.map((st) => {
              const info = stateStats.get(st)!;
              const isSel = st === selectedState;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSelectedState(st)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors cursor-pointer ${
                    isSel ? 'bg-[#0B1D34] text-white' : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{st}</span>
                    <span
                      className={`text-[10px] font-medium ${
                        isSel
                          ? 'text-[#D9A441]'
                          : info.dealers.length > 0
                            ? 'text-emerald-700'
                            : info.prospects.length > 0
                              ? 'text-amber-700'
                              : 'text-slate-400'
                      }`}
                    >
                      {info.dealers.length > 0
                        ? 'Covered'
                        : info.prospects.length > 0
                          ? 'Prospects'
                          : 'Gap'}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                      isSel ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {info.dealers.length} dlr · {info.prospects.length} pros · {info.projects.length} prj · {info.visits.length} vis
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected State Detail Panel */}
      {active && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-[#0B1D34]">{active.state}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {active.dealers.length} dealer(s) · {active.prospects.length} prospect(s) ·{' '}
                {active.projects.length} active project(s) · {formatCr(active.pipelineCr)} pipeline
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRoute('prospects')}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                Open Prospects
              </button>
              <button
                type="button"
                onClick={() => setRoute('travel')}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0B1D34] text-white cursor-pointer"
              >
                Plan Visit
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-slate-100 text-xs">
            <div>
              <h4 className="font-bold text-[#0B1D34] mb-2">Existing Dealers</h4>
              {active.dealers.length === 0 ? (
                <div className="text-slate-500">No existing dealer assigned.</div>
              ) : (
                <ul className="space-y-1.5">
                  {active.dealers.map((d) => (
                    <li key={d.id}>
                      <div className="font-semibold text-slate-800">{d.companyName}</div>
                      <div className="text-slate-500">{d.territory}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4 className="font-bold text-[#0B1D34] mb-2">Dealer Prospects</h4>
              {active.prospects.length === 0 ? (
                <div className="text-slate-500">No prospects listed yet.</div>
              ) : (
                <ul className="space-y-1.5">
                  {active.prospects.slice(0, 6).map((p) => (
                    <li key={p.id}>
                      <div className="font-semibold text-slate-800">
                        {p.companyName} ({p.fitRating})
                      </div>
                      <div className="text-slate-500">
                        {p.city} · {p.status}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4 className="font-bold text-[#0B1D34] mb-2">Top Projects</h4>
              {active.projects.length === 0 ? (
                <div className="text-slate-500">No counted projects in state.</div>
              ) : (
                <ul className="space-y-1.5">
                  {active.projects.slice(0, 5).map((p) => {
                    const c = calcProjectOpportunities(p, assumptions);
                    return (
                      <li key={p.id}>
                        <div className="font-semibold text-slate-800 truncate">{p.projectName}</div>
                        <div className="text-slate-500 font-mono tabular-nums">
                          {p.sector} · Valve {formatCr(c.valveOpportunityCr)}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
