import { env } from 'cloudflare:workers';
import { initialCampaign, advance, type Campaign } from '@/lib/game';
function binding(){if(!env.DB)throw new Error('Campaign storage is unavailable.');return env.DB;}
export async function loadCampaign(){const db=binding();await db.prepare('INSERT OR IGNORE INTO campaigns (id,state,revision) VALUES (?,?,0)').bind('outpost',JSON.stringify(initialCampaign())).run();const row=await db.prepare('SELECT state,revision FROM campaigns WHERE id=?').bind('outpost').first<{state:string;revision:number}>();if(!row)throw new Error('Campaign unavailable.');return {campaign:JSON.parse(row.state) as Campaign,revision:row.revision};}
export async function saveCampaign(campaign:Campaign,revision:number){const result=await binding().prepare('UPDATE campaigns SET state=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(campaign),'outpost',revision).run();return result.meta.changes===1;}
export function catchUp(s:Campaign){const elapsed=Math.max(0,(Date.now()-s.updatedAt)/3600000);advance(s,Math.min(elapsed,24*7));return s;}
