// app/api/tts/route.ts
import { NextRequest, NextResponse } from "next/server"
import OpenAI from "openai"

export const runtime = "nodejs"

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

export async function POST(request: NextRequest) {
  try {
    const { text } = await request.json()

    if (!text) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 })
    }

    const audioBuffer = await generateSpeech(text)

    return new NextResponse(audioBuffer, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Disposition": 'inline; filename="narration.mp3"',
      },
    })
  } catch (error) {
    console.error("Error in TTS:", error)
    return NextResponse.json({ error: "Failed to generate speech" }, { status: 500 })
  }
}

async function generateSpeech(text: string): Promise<Buffer> {
  const result = await openai.audio.speech.create({
    model: "gpt-4o-mini-tts",
    voice: "ash",
    input: text,
    instructions: "speak in a mystical, comedic tone",
    response_format: "mp3",
  })

  const arrayBuffer = await result.arrayBuffer()
  return Buffer.from(arrayBuffer)
}
