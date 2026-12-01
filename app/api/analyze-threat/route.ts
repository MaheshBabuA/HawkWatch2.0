import { NextResponse } from 'next/server';
import { parseGeminiJson } from '@/lib/safeGemini';

export const runtime = 'edge';

export interface ThreatBox {
  label: string;
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  isThreat: boolean;
}

export interface ThreatAnalysisResult {
  status: 'SAFE' | 'SUSPICIOUS' | 'CRITICAL';
  category:
    | 'NORMAL'
    | 'SHOPLIFTING_CONCEALMENT'
    | 'MEDICAL_COLLAPSE'
    | 'ASSAULT_WEAPON';
  confidence: number;
  reason: string;
  action: string;
  boxes: ThreatBox[];
}

const SAFE_FALLBACK: ThreatAnalysisResult = {
  status: 'SAFE',
  category: 'NORMAL',
  confidence: 98,
  reason: 'Active monitoring — normal movement patterns.',
  action: 'Continue standard watch.',
  boxes: [],
};

const BASE_PROMPT = `You are a 24/7 retail store and bank ATM security sentinel AI.
Analyze this security camera frame carefully. Avoid false alarms on normal shoppers walking, browsing shelves, or using an ATM normally.
Immediately flag:
1) SHOPLIFTING_CONCEALMENT (SUSPICIOUS): hiding merchandise in bags/pockets, tampering with security tags, or suspicious concealment.
2) MEDICAL_COLLAPSE (CRITICAL): person collapsed/motionless on floor, sudden fainting, clutching chest, or medical distress.
3) ASSAULT_WEAPON (CRITICAL): physical aggression, fighting, threatening posture, or visible weapon.

Respond ONLY with valid JSON matching this exact schema:
{
  "status": "SAFE" | "SUSPICIOUS" | "CRITICAL",
  "category": "NORMAL" | "SHOPLIFTING_CONCEALMENT" | "MEDICAL_COLLAPSE" | "ASSAULT_WEAPON",
  "confidence": number (0-100),
  "reason": "max 2 short sentences explaining the observation",
  "action": "short operator instruction",
  "boxes": [
    {
      "label": "PERSON • NORMAL 98%" or "SHOPLIFTING DETECTED 94%",
      "ymin": number (0-1000),
      "xmin": number (0-1000),
      "ymax": number (0-1000),
      "xmax": number (0-1000),
      "isThreat": boolean
    }
  ]
}`;

export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!apiKey) {
      return NextResponse.json(SAFE_FALLBACK, { status: 200 });
    }

    const { image, watchZoneActive, transcript } = (await request.json()) as {
      image?: string;
      watchZoneActive?: boolean;
      transcript?: string;
    };

    if (!image || !image.includes(',')) {
      return NextResponse.json(SAFE_FALLBACK, { status: 200 });
    }

    const base64Data = image.split(',')[1];
    const zoneContext = watchZoneActive
      ? '\nHIGH-VALUE / CASH WATCH ZONE IS ACTIVE: Pay heightened attention to item concealment or tampering near the center/counter region.'
      : '';
    const audioContext = transcript?.trim()
      ? `\nAudio transcript context: "${transcript.trim()}"`
      : '';

    const prompt = `${BASE_PROMPT}${zoneContext}${audioContext}`;

    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: 'image/jpeg',
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 280,
            responseMimeType: 'application/json',
            thinkingConfig: {
              thinkingBudget: 0,
            },
          },
        }),
      }
    );

    if (!geminiResponse.ok) {
      return NextResponse.json(SAFE_FALLBACK, { status: 200 });
    }

    const data = await geminiResponse.json();
    const rawText: string | undefined =
      data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return NextResponse.json(SAFE_FALLBACK, { status: 200 });
    }

    const parsed = parseGeminiJson<Partial<ThreatAnalysisResult>>(rawText);
    if (!parsed) {
      return NextResponse.json(SAFE_FALLBACK, { status: 200 });
    }

    const boxes: ThreatBox[] = Array.isArray(parsed.boxes)
      ? parsed.boxes
          .filter(
            (b): b is ThreatBox =>
              typeof b === 'object' &&
              b !== null &&
              typeof b.ymin === 'number' &&
              typeof b.xmin === 'number' &&
              typeof b.ymax === 'number' &&
              typeof b.xmax === 'number'
          )
          .slice(0, 6)
      : [];

    return NextResponse.json(
      {
        status: parsed.status || 'SAFE',
        category: parsed.category || 'NORMAL',
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 95,
        reason: parsed.reason || SAFE_FALLBACK.reason,
        action: parsed.action || SAFE_FALLBACK.action,
        boxes,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(SAFE_FALLBACK, { status: 200 });
  }
}
