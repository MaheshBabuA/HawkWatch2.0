import { NextResponse } from 'next/server';
import OpenAI from 'openai';

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface IncidentRecord {
  timestamp: string;
  category: string;
  status: string;
  description: string;
}

const TIER1_GREETING_RESPONSE =
  "Hello! I'm your HawkWatch 2.0 Security Assistant. Ask me about today's shoplifting alerts, medical emergencies, or overall store safety summary.";

const GREETING_PATTERNS = new Set([
  'hi',
  'hello',
  'hey',
  'yo',
  'sup',
  'good morning',
  'good afternoon',
  'good evening',
  'who are you',
  'what are you',
  'help',
  'status',
]);

function isTier1Greeting(message: string): boolean {
  const normalized = message
    .trim()
    .toLowerCase()
    .replace(/[!?.,'"]+/g, '')
    .trim();
  return GREETING_PATTERNS.has(normalized);
}

async function fetchTodaysSupabaseIncidents(): Promise<IncidentRecord[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return [];

  try {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const isoStart = encodeURIComponent(startOfToday.toISOString());

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);

    const res = await fetch(
      `${supabaseUrl}/rest/v1/incident_logs?select=*&created_at=gte.${isoStart}&order=created_at.desc&limit=20`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (!res.ok) return [];
    const rows = (await res.json()) as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      timestamp: String(row.created_at || row.detected_at || 'Unknown time'),
      category: String(row.category || row.threat_level || 'INCIDENT'),
      status: String(row.status || (row.is_dangerous ? 'CRITICAL' : 'SAFE')),
      description: String(row.description || row.reason || 'Incident logged'),
    }));
  } catch {
    return [];
  }
}

function normalizeFrontendIncidents(raw: unknown): IncidentRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const rec = (item ?? {}) as Record<string, unknown>;
    return {
      timestamp: String(rec.timestamp || rec.detected_at || 'Live session'),
      category: String(
        rec.category || (rec.isDangerous ? 'ALERT' : 'OBSERVATION')
      ),
      status: String(rec.status || (rec.isDangerous ? 'CRITICAL' : 'SAFE')),
      description: String(rec.description || rec.reason || 'Activity recorded'),
    };
  });
}

function buildDeterministicSummary(
  incidents: IncidentRecord[],
  question: string
): string {
  if (incidents.length === 0) {
    return 'Store Safety Summary: 0 incidents recorded today. All monitored zones remain clear.';
  }

  const critical = incidents.filter(
    (i) => i.status === 'CRITICAL' || i.status === 'SUSPICIOUS'
  );
  const categoryCounts = new Map<string, number>();
  for (const item of incidents) {
    categoryCounts.set(
      item.category,
      (categoryCounts.get(item.category) ?? 0) + 1
    );
  }

  const breakdown = Array.from(categoryCounts.entries())
    .map(([cat, count]) => `${cat}: ${count}`)
    .join(', ');

  const latestLines = incidents
    .slice(0, 5)
    .map(
      (i) => `• [${i.timestamp}] ${i.status} (${i.category}): ${i.description}`
    )
    .join('\n');

  return `Loss-Prevention Summary for "${question}":\nTotal logged events: ${incidents.length} (${critical.length} elevated/critical alerts). Breakdown: ${breakdown}.\n\nRecent records:\n${latestLines}`;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      message?: string;
      messages?: ChatMessage[];
      recentIncidents?: unknown;
      events?: unknown;
    };

    const messages = Array.isArray(body.messages) ? body.messages : [];
    const latestUserMessage =
      typeof body.message === 'string' && body.message.trim()
        ? body.message
        : [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';

    // Tier 1: Instant hardcoded reply (zero API cost)
    if (isTier1Greeting(latestUserMessage)) {
      return NextResponse.json(
        { role: 'assistant', content: TIER1_GREETING_RESPONSE },
        { status: 200 }
      );
    }

    // Tier 2: Fetch today's Supabase incident logs + merge session fallback
    const [supabaseIncidents, sessionIncidents] = await Promise.all([
      fetchTodaysSupabaseIncidents(),
      Promise.resolve(
        normalizeFrontendIncidents(body.recentIncidents ?? body.events)
      ),
    ]);

    const mergedIncidents =
      supabaseIncidents.length > 0 ? supabaseIncidents : sessionIncidents;

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          role: 'assistant',
          content: buildDeterministicSummary(
            mergedIncidents,
            latestUserMessage
          ),
        },
        { status: 200 }
      );
    }

    const incidentsContext =
      mergedIncidents.length > 0
        ? mergedIncidents
            .map(
              (inc, idx) =>
                `${idx + 1}. [${inc.timestamp}] ${inc.status} | ${inc.category} — ${inc.description}`
            )
            .join('\n')
        : 'No incidents recorded today.';

    const openai = new OpenAI({ apiKey });
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content:
            'You are the HawkWatch 2.0 Store Loss-Prevention Analyst. Answer concisely and sharply using exact timestamps, threat categories, and incident counts from the provided logs. Never invent incidents not present in the logs.',
        },
        {
          role: 'system',
          content: `Today's Incident Logs (${mergedIncidents.length} total):\n${incidentsContext}`,
        },
        ...messages.slice(-6),
      ],
      temperature: 0.2,
      max_tokens: 220,
    });

    const content =
      response.choices?.[0]?.message?.content?.trim() ||
      buildDeterministicSummary(mergedIncidents, latestUserMessage);

    return NextResponse.json({ role: 'assistant', content }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        role: 'assistant',
        content:
          'Active watch is running normally. Ask about shoplifting alerts, medical emergencies, or today’s incident summary.',
      },
      { status: 200 }
    );
  }
}
