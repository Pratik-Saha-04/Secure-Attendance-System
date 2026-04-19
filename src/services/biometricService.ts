import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export async function verifyFace(base64Image: string, referencePhotoURL?: string): Promise<boolean> {
  if (!referencePhotoURL) return true; // Initial registration

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          parts: [
            { text: "Compare these two images. Is it the same person? Answer only 'YES' or 'NO'." },
            { inlineData: { mimeType: "image/jpeg", data: base64Image } },
            { text: `Reference image URL: ${referencePhotoURL}` }
          ]
        }
      ]
    });

    return response.text?.trim().toUpperCase() === 'YES';
  } catch (error) {
    console.error("Biometric verification failed:", error);
    return false;
  }
}
