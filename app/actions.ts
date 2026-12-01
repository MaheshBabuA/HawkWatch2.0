"use server";

import { GoogleGenAI } from "@google/genai";
import { safeGenerateContent, parseGeminiJson } from "@/lib/safeGemini";

export interface VideoEvent {
    timestamp: string;
    description: string;
    isDangerous: boolean;
}

export async function detectEvents(base64Image: string, transcript: string = ''): Promise<{ events: VideoEvent[], rawResponse: string }> {
    console.log('Starting frame analysis...');
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!apiKey) {
        console.warn('GEMINI_API_KEY or GOOGLE_API_KEY environment variable is not set');
        return { events: [], rawResponse: '' };
    }

    if (!base64Image) {
        return { events: [], rawResponse: '' };
    }

    const base64Data = base64Image.split(',')[1];
    if (!base64Data) {
        return { events: [], rawResponse: '' };
    }

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Analyze this frame and determine if any of these specific dangerous situations are occurring:

1. Medical Emergencies:
- Person unconscious or lying motionless
- Person clutching chest/showing signs of heart problems
- Seizures or convulsions
- Difficulty breathing or choking
- A person with shortness of breath 

2. Falls and Injuries:
- Person falling or about to fall
- Person on the ground after a fall
- Person with tongue protrusion (or lingual protrusion)
- Signs of injury or bleeding
- Limping or showing signs of physical trauma

3. Distress Signals:
- Person calling for help or showing distress
- Panic attacks or severe anxiety symptoms
- Signs of fainting or dizziness
- usage of universal help signs 
- Headache or unease
- Signs of unconsciousness

4. Violence or Threats:
- Physical altercations
- Threatening behavior
- Weapons visible

5. Suspicious Activities:
- Shoplifting
- Vandalism
- Trespassing
${transcript ? `Consider this audio transcript from the scene: "${transcript}"
` : ''}
Return a JSON object in this exact format:

{
    "events": [
        {
            "timestamp": "mm:ss",
            "description": "Brief description of what's happening in this frame",
            "isDangerous": true/false // Set to true if the event involves a fall, injury, unease, pain, accident, or concerning behavior
        }
    ]
}`;

    const response = await safeGenerateContent(ai, {
        model: "gemini-3.8-flash",
        contents: [
            prompt,
            {
                inlineData: {
                    data: base64Data,
                    mimeType: 'image/jpeg',
                },
            },
        ],
    });

    const text = response?.text ?? '';
    if (!text) {
        return { events: [], rawResponse: '' };
    }

    const parsed = parseGeminiJson<{ events?: VideoEvent[] }>(text);
    if (!parsed) {
        return { events: [], rawResponse: '' };
    }

    return {
        events: Array.isArray(parsed.events) ? parsed.events : [],
        rawResponse: text,
    };
}
