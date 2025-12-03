import { type NextRequest, NextResponse } from "next/server"
import OpenAI from "openai"

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

/**
 * API Route: Generate meme from uploaded image
 *
 * TODO: Implement the following AI agents:
 * 1. Vision Agent - Analyze image with GPT-4o Vision ✅ IMPLEMENTED
 * 2. Template Selection Agent - Choose meme format
 * 3. Caption Agent - Generate captions ✅ IMPLEMENTED
 * 4. Image Render Agent - Create final meme
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const imageFile = formData.get("image") as File

    if (!imageFile) {
      return NextResponse.json({ error: "Image is required" }, { status: 400 })
    }

    // Call Vision Agent (GPT-4o Vision) - Analyzes the uploaded image
    const analysis = await analyzeImageWithVision(imageFile)

    // Convert analysis to meme prompt
    const memePrompt = analysis.description

    // Call Template Selection Agent
    const template = await selectMemeTemplate(memePrompt)

    // Call Caption Agent - Generates witty captions based on image analysis
    const captions = await generateCaptions(memePrompt, template, analysis)

    // TODO: Call Image Render Agent
    const imageUrl = await renderMemeImage(template, captions)

    // Placeholder response
    const meme = {
      topText: captions.topText || "THIS IMAGE",
      bottomText: captions.bottomText || "MADE ME LAUGH",
      template: template || "Generic Meme",
      imageUrl: imageUrl,
      analysis: analysis.description || "Image analyzed successfully",
    }

    return NextResponse.json({ meme })
  } catch (error) {
    console.error("Error in image-to-meme generation:", error)
    return NextResponse.json({ error: "Failed to generate meme" }, { status: 500 })
  }
}

// Vision Agent: Analyzes uploaded image using GPT-4o Vision
async function analyzeImageWithVision(
  imageFile: File,
): Promise<{ description: string; emotions: string[]; objects: string[] }> {
  // Check if API key is configured
  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY not set, using fallback analysis")
    return {
      description: "An image that could be turned into a meme",
      emotions: ["neutral"],
      objects: ["unknown"],
    }
  }

  try {
    // Convert File to base64 for OpenAI Vision API
    const arrayBuffer = await imageFile.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    const base64Image = buffer.toString("base64")
    const mimeType = imageFile.type || "image/jpeg"

    const response = await openai.chat.completions.create({
      model: "gpt-4o", // GPT-4o has vision capabilities
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Analyze this image and provide a detailed description that would be useful for creating a meme. Focus on:
1. What's happening in the image (actions, expressions, situations)
2. The emotional tone (funny, serious, awkward, etc.)
3. Key objects, people, or elements
4. Any text or signs visible
5. The overall vibe/mood

Return a JSON object with:
- "description": A detailed, meme-worthy description of what's happening
- "emotions": Array of emotions/feelings detected (e.g., ["surprise", "joy", "confusion"])
- "objects": Array of key objects/elements (e.g., ["person", "coffee", "laptop"])

Make the description funny, relatable, and perfect for meme caption generation.`,
            },
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${base64Image}`,
              },
            },
          ],
        },
      ],
      max_tokens: 300,
      response_format: { type: "json_object" },
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      throw new Error("No response from OpenAI Vision")
    }

    const analysis = JSON.parse(content) as {
      description: string
      emotions: string[]
      objects: string[]
    }

    console.log(`✅ Image analyzed: ${analysis.description}`)
    return {
      description: analysis.description || "An interesting image",
      emotions: analysis.emotions || ["neutral"],
      objects: analysis.objects || ["unknown"],
    }
  } catch (error) {
    console.error("Error analyzing image with Vision:", error)
    // Fallback analysis
    return {
      description: "An image that could be turned into a meme",
      emotions: ["neutral"],
      objects: ["unknown"],
    }
  }
}

async function selectMemeTemplate(prompt: string): Promise<string> {
  return "Generic Meme" // Placeholder
}

// Caption Agent: Generates witty captions based on image analysis
async function generateCaptions(
  prompt: string,
  template: string,
  imageAnalysis?: { description: string; emotions: string[]; objects: string[] },
): Promise<{ topText: string; bottomText: string }> {
  // Check if API key is configured
  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY not set, using fallback captions")
    return {
      topText: "THIS IMAGE",
      bottomText: "MADE ME LAUGH",
    }
  }

  try {
    // Create an optimized prompt that uses the image analysis
    const systemPrompt = `You are an expert meme caption generator with deep knowledge of internet culture, humor styles, and viral meme formats. Your job is to create captions that are:

1. **Witty & Humorous**: Use wordplay, irony, or unexpected twists
2. **Relatable**: Capture universal experiences people can instantly connect with
3. **Concise**: Top text: 2-4 words max. Bottom text: 3-6 words max
4. **Style-Appropriate**: Match the meme template's typical humor style
5. **Image-Aware**: Reference what's actually happening in the image
6. **Tone Flexibility**: Be sarcastic, dark, wholesome, or absurd based on context

IMPORTANT: Return ONLY valid JSON with "topText" and "bottomText" fields. No explanations, no markdown, just pure JSON.`

    // Build user prompt with image context
    const imageContext = imageAnalysis
      ? `\n\nImage Analysis:
- Description: ${imageAnalysis.description}
- Emotions detected: ${imageAnalysis.emotions.join(", ")}
- Key elements: ${imageAnalysis.objects.join(", ")}`
      : ""

    const userPrompt = `Create meme captions based on this image analysis: "${prompt}"
${imageContext}

Template: ${template}

Generate captions that are funny, relatable, and match the ${template} style. Make them punchy and memorable. The captions should reference what's happening in the image.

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
      max_tokens: 200,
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

    console.log(`✅ Generated captions from image: "${finalCaptions.topText}" / "${finalCaptions.bottomText}"`)
    return finalCaptions
  } catch (error) {
    console.error("Error generating captions from image:", error)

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
      topText: "THIS IMAGE",
      bottomText: "MADE ME LAUGH",
    }
  }
}

async function renderMemeImage(template: string, captions: { topText: string; bottomText: string }): Promise<string> {
  return "" // Return empty for now
}
