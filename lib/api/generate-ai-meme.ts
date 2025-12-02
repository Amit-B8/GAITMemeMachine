import type { GeneratedMeme } from "@/types/meme"

export async function generateAIMeme(): Promise<GeneratedMeme> {
  return {
    template: "AI Generated Meme",
    topText: "THIS IMAGE",
    bottomText: "MADE ME LAUGH",
    imageUrl: "/placeholder.svg",
    analysis: "A person with a surprised expression"
  }
}
