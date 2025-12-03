import { type NextRequest, NextResponse } from "next/server"
import OpenAI from "openai"

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

/**
 * API Route: Generate meme from text prompt
 *
 * TODO: Implement the following AI agents:
 * 1. Template Selection Agent - Choose appropriate meme template
 * 2. Caption Agent - Generate witty captions ✅ IMPLEMENTED
 * 3. Image Render Agent - Combine template + captions
 * 4. Nano Banana - Suggest alternative captions
 */
export async function POST(request: NextRequest) {
  try {
    const { prompt } = await request.json()

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 })
    }

    // Call Template Selection Agent (GPT-4o)
    const template = await selectMemeTemplate(prompt)

    // Call Caption Agent (GPT-4o) - Generates witty captions
    const captions = await generateCaptions(prompt, template)

    // TODO: Call Image Render Agent (DALL-E or HuggingFace)
    const imageUrl = await renderMemeImage(template, captions)

    // Placeholder response
    const meme = {
      topText: captions.topText || "WHEN YOU",
      bottomText: captions.bottomText || prompt.toUpperCase(),
      template: template || "Drake Format",
      imageUrl: imageUrl,
      analysis: `Generated meme based on: "${prompt}"`,
    }

    return NextResponse.json({ meme })
  } catch (error) {
    console.error("Error in text-to-meme generation:", error)
    return NextResponse.json({ error: "Failed to generate meme" }, { status: 500 })
  }
}

// TODO: Implement these agent functions
async function selectMemeTemplate(prompt: string): Promise<string> {
  // Call GPT-4o to analyze prompt and select appropriate template
  // Based on humor, context, and cultural relevance
  return "Drake Format" // Placeholder
}

async function generateCaptions(prompt: string, template: string): Promise<{ topText: string; bottomText: string }> {
  // Check if API key is configured
  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY not set, using fallback captions")
    return {
      topText: "WHEN YOU",
      bottomText: prompt.toUpperCase(),
    }
  }

  try {
    // Create an optimized prompt that instructs GPT-4o to generate witty meme captions
    const systemPrompt = `You are an expert meme caption generator with deep knowledge of internet culture, humor styles, and viral meme formats. Your job is to create captions that are:

1. **Witty & Humorous**: Use wordplay, irony, or unexpected twists
2. **Relatable**: Capture universal experiences people can instantly connect with
3. **Concise**: Top text: 2-4 words max. Bottom text: 3-6 words max
4. **Style-Appropriate**: Match the meme template's typical humor style
5. **Cultural Awareness**: Reference internet culture, trends, or common experiences
6. **Tone Flexibility**: Be sarcastic, dark, wholesome, or absurd based on context

IMPORTANT: Return ONLY valid JSON with "topText" and "bottomText" fields. No explanations, no markdown, just pure JSON.`

    const userPrompt = `Create meme captions for this scenario: "${prompt}"

Template: ${template}

Generate captions that are funny, relatable, and match the ${template} style. Make them punchy and memorable.

Return as JSON:
{
  "topText": "your top caption here",
  "bottomText": "your bottom caption here"
}`

    const response = await openai.chat.completions.create({
      model: "gpt-4o", // Using GPT-4o for best quality captions
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.95, // High temperature for maximum creativity and humor variation
      max_tokens: 200, // Increased for better context understanding
      response_format: { type: "json_object" }, // Force JSON response for reliable parsing
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      throw new Error("No response from OpenAI")
    }

    // Parse the JSON response
    const captions = JSON.parse(content) as { topText: string; bottomText: string }

    // Validate and return
    if (!captions.topText || !captions.bottomText) {
      throw new Error("Invalid caption format from AI")
    }

    const finalCaptions = {
      topText: captions.topText.toUpperCase().trim(),
      bottomText: captions.bottomText.toUpperCase().trim(),
    }

    console.log(`✅ Generated captions: "${finalCaptions.topText}" / "${finalCaptions.bottomText}"`)
    return finalCaptions
  } catch (error) {
    console.error("Error generating captions:", error)
    
    // Provide more specific error information
    if (error instanceof Error) {
      if (error.message.includes("API key")) {
        console.error("❌ OpenAI API key is invalid or missing")
      } else if (error.message.includes("rate limit")) {
        console.error("❌ OpenAI rate limit exceeded")
      } else {
        console.error(`❌ OpenAI error: ${error.message}`)
      }
    }
    
    // Fallback to simple captions if AI fails
    return {
      topText: "WHEN YOU",
      bottomText: prompt.toUpperCase(),
    }
  }
}

async function renderMemeImage(template: string, captions: { topText: string; bottomText: string }): Promise<string> {
  // Call DALL-E or HuggingFace to render the final meme
  return "" // Return empty for now - will use placeholder display
}
