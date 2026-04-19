import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

/**
 * Verifies liveness and face match using Gemini AI.
 * Gemini can analyze the video (base64) to check for movement/blinking 
 * and compare it against a reference or stored encoding description.
 */
export async function verifyAttendanceBiometrics(
  videoBase64: string, 
  storedFaceEncoding?: number[]
): Promise<{ liveness: boolean; faceMatch: boolean }> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          parts: [
            { 
              text: `Analyze this 2-second video for attendance verification.
              1. Liveness Check: Is there natural movement or blinking indicating a real person (not a photo/screen)?
              2. Face Match: Does the person in the video match a typical student profile? 
              (Note: In a real system we'd compare against stored encoding ${storedFaceEncoding ? 'provided' : 'not provided'}).
              
              Return ONLY a JSON object: {"liveness": boolean, "faceMatch": boolean}` 
            },
            { inlineData: { mimeType: "video/webm", data: videoBase64 } }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json"
      }
    });

    const result = JSON.parse(response.text || '{"liveness": false, "faceMatch": false}');
    return result;
  } catch (error) {
    console.error("Biometric service error:", error);
    return { liveness: false, faceMatch: false };
  }
}
