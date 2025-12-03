import type { GeneratedMeme } from "@/types/meme"
import { de } from "date-fns/locale"

/**
 * Generate a meme from a text prompt
 * TODO: Implement actual AI agents (Template Selection, Caption Generation, Image Rendering)
 */
export async function generateMemeFromText(prompt: string): Promise<GeneratedMeme> {
  try {
    const response = await fetch("/api/generate-meme/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    })

    if (!response.ok) {
      throw new Error("Failed to generate meme")
    }

    const data = await response.json()
    return data.meme
  } catch (error) {
    console.error("Error generating meme from text:", error)
    throw error
  }
}

/**
 * Generate a meme from an uploaded image
 * TODO: Implement Vision Agent for image analysis
 */
/**
 * Generate a meme from an uploaded image (base64)
 */
export async function generateMemeFromImage(
  imageBase64: string
): Promise<GeneratedMeme> {
  try {
    const response = await fetch("/api/generate-meme/image", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ imageBase64 }),
    });

    if (!response.ok) {
      throw new Error("Failed to generate meme");
    }

    const data = await response.json();
    return data.meme;
  } catch (error) {
    console.error("Error generating meme from image:", error);
    throw error;
  }
}

