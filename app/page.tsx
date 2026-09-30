'use client';

import { useEffect, useRef, useState } from 'react';
import { Swords, Plus, Play, Pause, Moon, Radio, Users, Crosshair, Clock3, ChevronRight, CircleHelp, Rocket, Factory as FactoryIcon, Bot } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import World from '@/components/world';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { initialCampaign, hordeSize, barricadeHealth, siegeState, rate, alphaWorking, timeLabel, CONSTRUCTION_COST, FACTORY_HEALTH, ALPHA_HEALTH, fighterRoster, residentRoster, factoryRoster, factoryRate, type Campaign, type Action, type AgentSnapshot } from '@/lib/game';

type CombatBatch = Extract<Action, { type: 'combat' }>;
type DamageQueue = {
 hits: Map<number, number>; walls: Map<number, number>;
 residents: Map<string, number>; factories: Map<string, number>; shipDamage: number;
};
function emptyDamage(): DamageQueue {
 return { hits: new Map(), walls: new Map(), residents: new Map(), factories: new Map(), shipDamage: 0 };
}

export default function Home() {
 const [s, setS] = useState<Campaign>(() => initialCampaign());
 const [selected, setSelected] = useState(0);
 const [open, setOpen] = useState(false);
 const [help, setHelp] = useState(false);
 const [name, setName] = useState('');
 const [project, setProject] = useState('');
 const [tool, setTool] = useState('Codex');
 const [busy, setBusy] = useState(true);
 const [error, setError] = useState('');
 const [ready, setReady] = useState(false);
 const [captainId, setCaptainId] = useState('alpha');
 const [resetKey, setResetKey] = useState(0);
 const [nightView, setNightView] = useState(false);
 const [connectOpen, setConnectOpen] = useState(false);
 const [connected, setConnected] = useState(false);
 const [connecting, setConnecting] = useState(false);
 const [connectError, setConnectError] = useState('');
 const [enabled, setEnabled] = useState(false);
 const [combatDamage, setCombatDamage] = useState<DamageQueue>(emptyDamage);
 const pendingBatch = useRef<CombatBatch | null>(null);
 const pendingDamage = useRef(emptyDamage());
 const revision = useRef(0);
 const locked = useRef(false);
 const loaded = useRef(false);
 const actionRef = useRef<(a: Action) => Promise<boolean>>(async () => false);
 const loadRef = useRef<() => Promise<void>>(async () => {});
 const campaignRef = useRef(s);

 function updateCombatView() {
  const queue = pendingDamage.current, batch = pendingBatch.current;
  const view: DamageQueue = { hits: new Map(queue.hits), walls: new Map(queue.walls), residents: new Map(queue.residents), factories: new Map(queue.factories), shipDamage: queue.shipDamage + (batch?.shipDamage || 0) };
  for (const hit of batch?.hits || []) view.hits.set(hit.id, (view.hits.get(hit.id) || 0) + hit.damage);
  for (const hit of batch?.walls || []) view.walls.set(hit.id, (view.walls.get(hit.id) || 0) + hit.damage);
  for (const hit of batch?.residents || []) view.residents.set(hit.id, (view.residents.get(hit.id) || 0) + hit.damage);
  for (const hit of batch?.factories || []) view.factories.set(hit.id, (view.factories.get(hit.id) || 0) + hit.damage);
  setCombatDamage(view);
 }

 function clearCombat() {
  pendingDamage.current = emptyDamage(); pendingBatch.current = null;
  setCombatDamage(emptyDamage());
 }
 function acceptCampaign(campaign: Campaign, nextRevision: number) {
  if (campaign.runId !== campaignRef.current.runId) {
   clearCombat(); setResetKey(k => k + 1); setSelected(0);
  }
  revision.current = nextRevision; campaignRef.current = campaign; setS(campaign);
 }
 async function load() {
  if (locked.current) return;
  locked.current = true;
  if (!loaded.current) setBusy(true);
  try {
   const res = await fetch('/api/campaign', { cache: 'no-store' });
   const data = await res.json() as { campaign: Campaign; revision: number; error?: string };
   if (!res.ok) throw new Error(data.error || 'Campaign unavailable.');
   acceptCampaign(data.campaign, data.revision); loaded.current = true; setReady(true); setError('');
  } catch (e) { setError((e as Error).message); }
  finally { locked.current = false; setBusy(false); }
 }
 useEffect(() => { loadRef.current = load; });
 useEffect(() => {
  const firstLoad = setTimeout(() => loadRef.current(), 0);
  const timer = setInterval(() => { if (!locked.current) loadRef.current(); }, 15000);
  return () => { clearTimeout(firstLoad); clearInterval(timer); };
 }, []);
 async function command(a: Action) {
  if (!ready) return false;
  const isCombat = a.type === 'combat';
  if (isCombat && locked.current) return false;
  if (isCombat && a.runId !== campaignRef.current.runId) return false;
  if (!isCombat) { setBusy(true); setError(''); }
  // Let a clicked command follow an in-flight combat save instead of dropping it.
  while (locked.current) await new Promise(resolve => setTimeout(resolve, 25));
  locked.current = true;
  try {
   const res = await fetch('/api/campaign', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ revision: revision.current, action: a }),
   });
   const data = await res.json() as { campaign: Campaign; revision: number; error?: string };
   if (!res.ok) {
    if (data.campaign) acceptCampaign(data.campaign, data.revision);
    throw new Error(data.error || 'Campaign unavailable.');
   }
   acceptCampaign(data.campaign, data.revision);
   if (a.type === 'restart') { clearCombat(); setResetKey(k => k + 1); }
   setError(''); return true;
  } catch (e) { setError((e as Error).message); return false; }
  finally { locked.current = false; if (!isCombat) setBusy(false); }
 }
 useEffect(() => { actionRef.current = command; });
 function recordHit<K extends 'hits' | 'walls' | 'residents' | 'factories'>(kind: K, id: K extends 'hits' | 'walls' ? number : string, cap: number) {
  if (!ready || campaignRef.current.overrunAt) return;
  const queue = pendingDamage.current[kind] as Map<typeof id, number>;
  queue.set(id, Math.min(cap, (queue.get(id) || 0) + 1));
  updateCombatView();
 }
 function shipHit(damage: number) {
  if (!ready || campaignRef.current.overrunAt || !Number.isFinite(damage) || damage <= 0) return;
  pendingDamage.current.shipDamage = Math.min(100, pendingDamage.current.shipDamage + damage);
  updateCombatView();
 }
 function queuedDamage(kind: 'hits' | 'walls' | 'residents' | 'factories', id: number | string) {
  const queue = combatDamage[kind] as Map<number | string, number>;
  return queue.get(id) || 0;
 }
 useEffect(() => {
  let sending = false;
  const timer = setInterval(async () => {
   if (sending || locked.current || !loaded.current || document.hidden || campaignRef.current.overrunAt) return;
   // Hidden tabs relinquish the lease so offline siege catch-up can continue.
   if (!pendingBatch.current) {
    const queue = pendingDamage.current;
    pendingBatch.current = {
     type: 'combat', batchId: crypto.randomUUID(), runId: campaignRef.current.runId,
     hits: Array.from(queue.hits, ([id, damage]) => ({ id, damage })),
     walls: Array.from(queue.walls, ([id, damage]) => ({ id, damage })),
     residents: Array.from(queue.residents, ([id, damage]) => ({ id, damage })),
     factories: Array.from(queue.factories, ([id, damage]) => ({ id, damage })),
     shipDamage: queue.shipDamage, visual: true,
    };
    // New hits belong to the next batch. Retrying never mutates this batch.
    pendingDamage.current = emptyDamage();
   }
   const batch = pendingBatch.current;
   sending = true;
   try {
    if (await actionRef.current(batch)) {
     if (pendingBatch.current === batch) pendingBatch.current = null;
     updateCombatView();
    }
   } finally { sending = false; }
  }, 1000);
  return () => clearInterval(timer);
 }, []);

 const lost = !!s.overrunAt;
 const disabled = busy || !ready || lost;
 const factories = factoryRoster(s);
 const factoryHealth = (id: string, hp: number) => Math.max(0, hp - queuedDamage('factories', id));
 const livingFactories = factories.filter(f => factoryHealth(f.id, f.hp) > 0 && f.progress >= CONSTRUCTION_COST);
 const output = livingFactories.reduce((total, f) => total + factoryRate(s, f), 0);
 const residents = residentRoster(s);
 const aliveAlphas = residents.filter(r => r.hp - queuedDamage('residents', r.id) > 0).length;
 const active = residents.filter(r => r.hp - queuedDamage('residents', r.id) > 0 && alphaWorking(s, r.id)).length;
 const aliveFighters = fighterRoster(s).filter(f => f.hp - queuedDamage('hits', f.id) > 0).length;
 const shipHealth = Math.max(0, s.health - combatDamage.shipDamage);
 const siege = siegeState(s);
 const breachedWalls = barricadeHealth({ ...s, siegeState: { ...siege, walls: siege.walls.map((hp, id) => Math.max(0, hp - queuedDamage('walls', id))) } }).filter(hp => hp <= 0).length;
 const captain = s.captains.find(c => c.id === captainId) || s.captains[0];
 const selectedFactory = factories[selected] || factories[0];
 const ownerFactories = captain ? factories.filter(f => f.ownerId === captain.id || f.ownerId.startsWith(`${captain.id}/sub/`)) : [];
 const ownerHp = captain ? Math.max(0, (captain.hp ?? ALPHA_HEALTH) - queuedDamage('residents', captain.id)) : 0;

 useEffect(() => { const timer = setTimeout(() => setEnabled(localStorage.getItem('lastlight-live') === '1'), 0); return () => clearTimeout(timer); }, []);
 useEffect(() => {
  if (!enabled || !ready || lost) return;
  let cancelled = false, polling = false;
  async function poll() {
   if (polling || locked.current) return;
   polling = true; setConnecting(true);
   try {
    const res = await fetch('http://127.0.0.1:7148/api/agents', { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error('Companion unavailable.');
    const data = await res.json() as { agents: AgentSnapshot[]; scannedAt: number; warnings: string[] };
    if (!Array.isArray(data.agents) || Date.now() - data.scannedAt > 15000) throw new Error('Companion activity is out of date.');
    if (cancelled) return;
    if (await actionRef.current({ type: 'sync', agents: data.agents })) {
     setConnected(true); setConnectError(data.warnings.join(' ')); setConnectOpen(false);
    }
   } catch {
    if (!cancelled) {
     setConnected(false);
     setConnectError('Start the local companion on this computer, then retry. If your browser asks for local network access, allow it.');
    }
   } finally { polling = false; if (!cancelled) setConnecting(false); }
  }
  poll(); const timer = setInterval(poll, 5000);
  return () => { cancelled = true; clearInterval(timer); };
 }, [enabled, ready, lost]);
 function connect() { localStorage.setItem('lastlight-live', '1'); setEnabled(true); }
 async function demo() {
  setEnabled(false); localStorage.removeItem('lastlight-live'); setConnected(false);
  if (await command({ type: 'demo' })) setConnectOpen(false);
 }
 useEffect(() => {
  const ctx = (document as unknown as { modelContext?: { registerTool: (tool: unknown, options: unknown) => Promise<void> } }).modelContext;
  if (!ctx?.registerTool) return;
  const lifecycle = new AbortController();
  const activityTool = {
   name: 'lastlight_set_captain_activity', title: 'Set ALPHA activity',
   description: 'Start or pause an existing manual ALPHA work session. Resuming work revives its destroyed ALPHA while the landing ship survives.',
   inputSchema: { type: 'object', properties: { captainId: { type: 'string' }, active: { type: 'boolean' } }, required: ['captainId', 'active'], additionalProperties: false },
   annotations: { readOnlyHint: false, untrustedContentHint: false },
   execute: async (input: unknown) => {
    const a = input as { captainId?: unknown; active?: unknown };
    if (!a || typeof a.captainId !== 'string' || typeof a.active !== 'boolean') throw new Error('captainId and active are required.');
    if (campaignRef.current.overrunAt) throw new Error('The landing ship was destroyed. Start a new landing to continue.');
    const c = campaignRef.current.captains.find(c => c.id === a.captainId);
    if (!c) throw new Error('ALPHA not found.');
    if (c.source === 'live') throw new Error('This ALPHA follows a live coding session.');
    if (c.active === a.active && ((c.hp ?? ALPHA_HEALTH) > 0 || !a.active)) return { id: c.id, active: c.active };
    if (!await actionRef.current({ type: 'toggle', id: c.id })) throw new Error('Command could not be saved.');
    return { id: c.id, active: a.active };
   },
  };
  try { Promise.resolve(ctx.registerTool(activityTool, { signal: lifecycle.signal })).catch(console.error); }
  catch (e) { console.error(e); }
  return () => lifecycle.abort();
 }, []);

 return <div className={`world-app ${nightView ? 'night-view' : ''} ${lost ? 'campaign-lost' : ''}`}>
  <World campaign={s} selected={selected} onBuilding={setSelected} onCaptain={setCaptainId} resetKey={resetKey} night={nightView} focusedCaptain={captainId}
   onFighterHit={id => recordHit('hits', id, 3)} onWallHit={section => recordHit('walls', section, 24)}
   onResidentHit={id => recordHit('residents', id, 3)} onFactoryHit={id => recordHit('factories', id, 24)} onShipHit={shipHit} combatReady={ready && !lost} />
  <header className="world-header">
   <div className="world-brand"><span><Bot size={22} /></span><div>Bot Invasion<small>YOUR WORK. THEIR INVASION.</small></div></div>
   <div className="world-stats"><div><Users size={17} /><strong>{aliveFighters}</strong><span>battle bots</span></div><div><FactoryIcon size={17} /><strong>{livingFactories.length}</strong><span>factories</span></div><div><Radio size={17} /><strong>{active}</strong><span>working ALPHAs</span></div></div>
   <div className="world-day"><span className="day-tag">Day {String(s.day).padStart(2, '0')} <small>{timeLabel(s)}</small></span><button className="round-button" aria-label={nightView ? 'Show daytime world' : 'Show nighttime world'} title="Change lighting" onClick={() => setNightView(!nightView)}><Moon size={17} /></button><button className="round-button" aria-label="How Bot Invasion works" onClick={() => setHelp(true)}><CircleHelp size={18} /></button></div>
  </header>
  <main className="world-hud">
   <aside className="roster-panel floating-panel">
    <div className="floating-heading"><div><span className="micro-label">INVASION COMMAND</span><h1>Your ALPHAs <small>{String(aliveAlphas).padStart(2, '0')}</small></h1></div><button className="add-round" onClick={() => setOpen(true)} aria-label="Spawn ALPHA" disabled={s.liveMode || s.captains.length >= 12 || disabled}><Plus size={20} /></button></div>
    <p className="panel-intro">{s.liveMode ? 'Each working chat builds its own bot factory.' : 'Start work. Build factories. Hold the planet.'}</p>
    <button className={`connect-agents ${connected ? 'connected' : ''}`} onClick={() => setConnectOpen(true)}><Radio size={15} />{connected ? 'Local agents connected' : s.liveMode ? 'Companion disconnected' : 'Connect real agents'}<ChevronRight size={14} /></button>
    <div className="world-roster">{s.captains.map((c, i) => {
     const dead = (c.hp ?? ALPHA_HEALTH) - queuedDamage('residents', c.id) <= 0;
     const working = rate(c) > 0;
     return <article key={c.id} className={`agent-row ${captain?.id === c.id ? 'selected-agent' : ''} ${c.status === 'waiting' ? 'waiting-agent' : ''} ${dead ? 'destroyed-agent' : ''}`}>
      <button className="agent-select" onClick={() => setCaptainId(c.id)} aria-label={`Inspect ALPHA ${c.name}`}><span className={`agent-avatar color-${i % 4}`}><Bot size={19} /></span><span><strong title={c.name}>{c.name}</strong><small>{c.project}</small><em className={dead ? 'agent-destroyed' : c.status === 'waiting' ? 'agent-waiting' : working ? 'agent-working' : ''}>{dead ? 'Destroyed · Resume chat to revive' : c.status === 'waiting' ? 'Needs you · Vulnerable' : working ? 'ALPHA · Building factories' : 'ALPHA · Idle & vulnerable'}</em></span></button>
      {c.source === 'live' ? <span className={`live-status ${c.status === 'waiting' ? 'needs-you' : ''}`} title={dead ? 'Resume work in this chat to revive' : c.status === 'waiting' ? 'Waiting for your answer' : working ? 'Working in your coding app' : 'Session idle'}>{c.status === 'waiting' ? '?' : working ? <Radio size={14} /> : <Pause size={14} />}</span> : <button className={`activity-button ${working ? 'active' : ''}`} disabled={disabled} onClick={() => command({ type: 'toggle', id: c.id })} aria-label={`${working ? 'Pause' : dead ? 'Revive' : 'Start'} ${c.name}`} title={`${working ? 'Pause work' : dead ? 'Resume work & revive' : 'Start work'}: ${c.name}`}>{working ? <Pause size={15} /> : <Play size={15} />}</button>}
     </article>;
    })}{!s.captains.length && <p className="empty-roster">Start a chat in Codex or Claude Code. The landing ship will deploy its ALPHA.</p>}</div>
    <div className="roster-summary"><span><Clock3 size={14} />{Math.round(s.worked)} work-minutes</span><span>{Math.floor(s.recruited)} bots produced</span></div>
    <div className="field-updates"><div className="micro-label">PLANET TRANSMISSIONS</div>{s.log.slice(0, 2).map(l => <div className="field-update" key={l.id}><time>{l.time}</time><p>{l.text}</p></div>)}</div>
   </aside>

   <aside className="right-panels">
    <section className="outpost-panel floating-panel">
     <div className="floating-heading"><div><span className="micro-label">ALPHA DEPLOYMENT FACTORY</span><h2>Landing ship</h2></div><span className="base-icon"><Rocket size={22} /></span></div>
     <div className="horde-status"><span /><strong>{lost ? 'Landing ship destroyed' : `${hordeSize(s)} enemies approaching`}</strong><small>{lost ? 'This invasion has ended.' : `${aliveFighters + aliveAlphas} bots & builders · ${breachedWalls ? `${breachedWalls} shield breaches` : 'Shields holding'}`}</small></div>
     <div className="health-line"><span>Ship hull</span><strong>{Math.round(shipHealth)}%</strong></div><Progress value={shipHealth} aria-label="Landing ship hull" />
     <div className="outpost-values"><span>ALPHAs alive <strong>{aliveAlphas}</strong></span><span>Factories producing <strong>{livingFactories.length} / {factories.length}</strong></span></div>
     <div className="world-production"><span><Swords size={15} />+{output.toFixed(0)}<small> battle bots / hr</small></span></div>
    </section>

    {captain && <section className="captain-panel floating-panel">
     <div className="floating-heading"><div><span className="micro-label">SELECTED ALPHA</span><h2>{captain.name}</h2></div><span className="tool-pill">{captain.tool}</span></div>
     <p className="selected-project">{captain.project}</p>
     <div className="alpha-health"><span><Bot size={14} />ALPHA health</span><strong>{ownerHp} / {ALPHA_HEALTH}</strong></div>
     {captain.source === 'live' && <div className={`conversation-card ${captain.status === 'waiting' ? 'waiting' : ''} ${ownerHp <= 0 ? 'destroyed' : ''}`}><strong>{lost ? 'Deployment ship lost' : ownerHp <= 0 ? 'Resume this chat to revive' : captain.status === 'waiting' ? 'Your ALPHA needs you' : rate(captain) > 0 ? 'Building the invasion' : 'Idle ALPHA is vulnerable'}</strong><p>{lost ? 'Start a new landing before deploying ALPHAs again.' : ownerHp <= 0 ? 'Working again in the same chat revives this ALPHA. A new chat deploys a new one.' : captain.status === 'waiting' ? 'Answer the request in your coding app to send this ALPHA back to work.' : 'Activity follows this session automatically.'}</p>{captain.openUrl ? <a className="button" href={captain.openUrl}>Open in {captain.tool}<ChevronRight size={14} /></a> : <small>Open the session in your coding app to continue.</small>}</div>}
     <div className="subagents"><span>Extra ALPHAs <small>Each sub-agent owns a factory</small></span><div><button aria-label={`Remove sub-agent ALPHA from ${captain.name}`} disabled={captain.source === 'live' || captain.subagents === 0 || disabled} onClick={() => command({ type: 'subagents', id: captain.id, count: captain.subagents - 1 })}>−</button><strong>{captain.subagents}</strong><button aria-label={`Add sub-agent ALPHA to ${captain.name}`} disabled={captain.source === 'live' || captain.subagents === 8 || disabled} onClick={() => command({ type: 'subagents', id: captain.id, count: captain.subagents + 1 })}>+</button></div></div>
     <div className="alpha-factories">{ownerFactories.map((f, i) => {
      const hp = factoryHealth(f.id, f.hp), complete = f.progress >= CONSTRUCTION_COST, percent = Math.min(100, f.progress / CONSTRUCTION_COST * 100);
      return <div className={`factory-status ${hp <= 0 ? 'factory-destroyed' : ''}`} key={f.id}><div><FactoryIcon size={14} /><strong>{i === 0 ? 'Battle bot factory' : `Sub-agent factory ${i}`}</strong><span>{hp <= 0 ? 'Destroyed' : complete ? 'Producing' : `${Math.floor(percent)}% built`}</span></div><Progress value={complete ? hp / FACTORY_HEALTH * 100 : percent} aria-label={complete ? `Factory ${i + 1} health` : `Factory ${i + 1} construction`} /><small>{hp <= 0 ? 'Resume work to rebuild this factory.' : `Hull ${hp} / ${FACTORY_HEALTH} · ${complete ? `+${factoryRate(s, f).toFixed(0)} battle bots / hr` : alphaWorking(s, f.ownerId) ? 'ALPHA constructing' : 'Awaiting work'}`}<span>{Math.floor(f.produced)} produced</span></small></div>;
     })}</div>
     <div className="selected-session"><Clock3 size={14} /><span>{Math.floor(captain.minutes)} min working</span><strong>{ownerHp <= 0 ? 'Awaiting revival' : rate(captain) > 0 ? 'Constructing' : 'Work paused'}</strong></div>
    </section>}
   </aside>

   {error && <div className="world-alert" role="alert">{error}<button onClick={() => load()}>Retry</button></div>}
   {lost && <section className="loss-card floating-panel" role="status"><span className="loss-icon"><Rocket size={28} /></span><span className="micro-label">INVASION LOST</span><h2>The landing ship fell.</h2><p>Your ALPHA factory is gone. This run cannot deploy or revive bots. Start a new landing to invade again.</p><button className="button primary full" disabled={busy || !ready} onClick={() => command({ type: 'restart' })}><Rocket size={16} />Start a new landing</button></section>}
   {!lost && <div className="world-context town-context"><span className="context-icon"><FactoryIcon size={19} /></span><div><span className="micro-label">{selectedFactory ? factoryHealth(selectedFactory.id, selectedFactory.hp) <= 0 ? 'FACTORY DESTROYED' : selectedFactory.progress >= CONSTRUCTION_COST ? 'BATTLE BOT FACTORY · PRODUCING' : 'BATTLE BOT FACTORY · CONSTRUCTING' : 'ALPHA FACTORY NETWORK'}</span><strong>{selectedFactory ? residents.find(r => r.id === selectedFactory.ownerId)?.name || 'Bot factory' : 'Deploy an ALPHA to begin'}</strong><small>{selectedFactory ? `Hull ${factoryHealth(selectedFactory.id, selectedFactory.hp)} / ${FACTORY_HEALTH} · ${Math.floor(selectedFactory.produced)} battle bots produced` : 'Start a working chat to build a new factory.'}</small>{selectedFactory && selectedFactory.progress < CONSTRUCTION_COST && <Progress value={selectedFactory.progress / CONSTRUCTION_COST * 100} aria-label="Factory construction progress" />}</div><button className="button" disabled={!factories.length} onClick={() => setSelected((selected + 1) % factories.length)} aria-label="Inspect next bot factory"><ChevronRight size={17} /></button></div>}
   <div className="world-bottom"><div className="simulation-tag"><span>{lost ? 'RUN ENDED' : s.liveMode ? 'LIVE AGENTS' : 'DEMO'}</span><small>{lost ? 'Start a new landing to continue.' : s.liveMode ? connected ? 'Connected · Updates every 5 seconds' : 'Activity paused · Companion disconnected' : ready ? 'Campaign saved · Demo ALPHAs' : 'Loading saved invasion…'}</small></div><div className="world-actions"><button className="button" disabled={s.liveMode || disabled} onClick={() => command({ type: 'advance' })}><Clock3 size={16} />Simulate 1 hour</button><button className="button" disabled={disabled} onClick={() => command({ type: 'night' })}><Moon size={16} />Stop for the night</button><button className="round-button" onClick={() => setResetKey(k => k + 1)} aria-label="Reset camera" title="Reset camera"><Crosshair size={17} /></button></div><div className="camera-hint">Drag to explore · Scroll to zoom</div></div>
  </main>

  <Dialog open={connectOpen} onOpenChange={setConnectOpen}><DialogContent className="campaign-dialog"><DialogTitle>Deploy your coding agents</DialogTitle><DialogDescription>A local companion connects Codex and Claude Code sessions from this computer.</DialogDescription><div className="help-content"><p><strong>1. Start the companion</strong><br />Open <code>Start-Lastlight-Companion.command</code> in the project folder. Leave its terminal running.</p><p><strong>2. Connect this browser</strong><br />Allow local network access if your browser asks. Keep Bot Invasion open to build from live activity.</p><p><strong>3. Keep your ALPHAs working</strong><br />Each working chat and sub-agent builds its own battle bot factory. If an agent is waiting, open its conversation and respond. Resuming a destroyed ALPHA’s chat revives it while the ship survives.</p><p className="connection-note">Recent local sessions only. ChatGPT sign-in does not connect cloud chats. Session titles, project names and status are saved to your private campaign; conversation text stays on this computer.</p></div>{connectError && <p className="form-error" role="status">{connectError}</p>}<button className="button primary full" onClick={connect} disabled={!ready || connecting || lost}>{connecting ? 'Looking for the companion…' : connected ? 'Connected to local agents' : enabled ? 'Retrying automatically…' : 'Connect agents'}</button><button className="button full" onClick={demo} disabled={disabled}>Use demo ALPHAs</button></DialogContent></Dialog>
  <Dialog open={open} onOpenChange={setOpen}><DialogContent className="campaign-dialog"><DialogTitle>Deploy an ALPHA</DialogTitle><DialogDescription>A new work session deploys a builder from the landing ship.</DialogDescription><form onSubmit={async e => { e.preventDefault(); if (await command({ type: 'add', name, project, tool })) { setOpen(false); setName(''); setProject(''); } }}><label>ALPHA name<Input value={name} onChange={e => setName(e.target.value)} required maxLength={40} placeholder="e.g. Atlas" /></label><label>Project or task<Input value={project} onChange={e => setProject(e.target.value)} required maxLength={90} placeholder="e.g. Work · Authentication" /></label><label>Coding agent<Select value={tool} onValueChange={setTool}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['Codex', 'Claude Code', 'Other'].map(v => <SelectItem value={v} key={v}>{v}</SelectItem>)}</SelectContent></Select></label><p className="deployment-note"><Bot size={17} />Every ALPHA builds a factory. Factories make the battle bots.</p>{error && <p role="alert" className="form-error">{error}</p>}<button className="button primary full" disabled={disabled}>Start work & deploy</button></form></DialogContent></Dialog>
  <Dialog open={help} onOpenChange={setHelp}><DialogContent className="campaign-dialog"><DialogTitle>Your work powers the invasion</DialogTitle><DialogDescription>Land on a hostile planet. Build your bot army. Survive as long as you can.</DialogDescription><div className="help-content"><p><strong>Every agent is an ALPHA.</strong> A chat deploys an ALPHA builder, and each sub-agent adds another. Each ALPHA builds and maintains its own battle bot factory. Factories produce the bots that fight the enemies.</p><p><strong>Build while you work.</strong> A factory takes about five minutes of active work to construct. A completed factory produces 60 battle bots per hour, including while its ALPHA is idle. Destroyed factories stop producing; their working ALPHAs reconstruct them.</p><p><strong>There is no final wave.</strong> About three enemies arrive for every battle bot and ALPHA builder, including sub-agents. The horde grows with your population and keeps its strength after losses. Broken shields leave holes enemies can use to attack builders, factories and the ship. When work stops, factories and bots are gradually destroyed. Fewer factories mean fewer replacements, and eventually the landing ship falls.</p><p><strong>Stuck or idle ALPHAs are vulnerable.</strong> An unanswered request pauses construction. An ALPHA has three health points and can be destroyed. Resume working in that same chat to revive it, or start a new chat to deploy a new ALPHA.</p><p><strong>The ship is your ALPHA factory.</strong> It deploys new ALPHAs and revives existing ones. Its destruction ends the run permanently. You can then start a new landing.</p><p><strong>Connect real agents</strong> with the local companion. Activity follows recent local Codex and Claude Code sessions. Open an ALPHA’s conversation to answer requests. If the companion disconnects, work expires after 25 seconds; quiet sessions become idle after 30 minutes. Detection depends on local session files.</p><p><strong>Demo mode</strong> lets you start and pause sessions yourself. “Simulate 1 hour” advances the invasion. “Stop for the night” pauses all work and simulates eight hours of attacks. Progress and damage are saved, with up to seven days of offline catch-up.</p><p className="connection-note">Normal ChatGPT chats and cloud-only agents are not connected by signing in. The companion shares session titles, project names and activity status, without conversation messages.</p></div></DialogContent></Dialog>
  <Dialog open={!!s.report && !lost} onOpenChange={v => { if (!v) command({ type: 'dismiss' }); }}><DialogContent className="campaign-dialog night-dialog"><Moon size={30} /><DialogTitle>The landing ship survived.</DialogTitle><DialogDescription>Morning report · Day {s.report?.day}. The planet is still fighting back.</DialogDescription><div className="report-grid"><div><strong>{s.report?.troopsLost}</strong><span>battle bots lost</span></div><div><strong>{s.report?.defenseLost ?? 0}</strong><span>fortification lost</span></div><div><strong>{s.report?.healthLost}%</strong><span>ship hull lost</span></div></div><p>Resume your chats to revive ALPHAs, rebuild factories and replace your battle bots.</p><button className="button primary full" onClick={() => command({ type: 'dismiss' })}>Back to invasion</button></DialogContent></Dialog>
 </div>;
}
