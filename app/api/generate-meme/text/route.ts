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

    console.log(`\n🎬 Starting meme generation for: "${prompt}"`)

    // Agent 1: Template Selection Agent (GPT-4o)
    // Analyzes prompt and selects best template
    const templateId = await selectMemeTemplate(prompt)
    console.log(`📋 Selected template ID: ${templateId}`)

    // Agent 2: Caption Agent (GPT-4o) - Generates witty captions
    // Creates text based on prompt and template style
    const captions = await generateCaptions(prompt, templateId)
    console.log(`✏️ Generated captions: "${captions.topText}" / "${captions.bottomText}"`)

    // Agent 3: Image Render Agent (Imgflip API or DALL-E)
    // TODO: Combine template + captions into final image
    // For now, return template URL as preview
    const imageUrl = await renderMemeImage(templateId, captions)

    // Response with template metadata for frontend
    const meme = {
      templateId: templateId,
      topText: captions.topText || "WHEN YOU",
      bottomText: captions.bottomText || prompt.toUpperCase(),
      imageUrl: imageUrl,
      status: "template_selected_captions_generated",
      nextStep: "render_image",
      analysis: `Generated meme based on: "${prompt}"`,
    }

    console.log(`✅ Meme generation complete\n`)
    return NextResponse.json({ meme })
  } catch (error) {
    console.error("Error in text-to-meme generation:", error)
    return NextResponse.json({ error: "Failed to generate meme" }, { status: 500 })
  }
}

// TODO: Implement these agent functions

/**
 * Template Selection Agent
 * 
 * Analyzes user prompt and selects the best meme template from Imgflip.
 * 
 * Process:
 * 1. Fetch available templates from Imgflip
 * 2. Use GPT-4o to analyze user prompt
 * 3. Match prompt to best template based on:
 *    - Sentiment (funny, dark, relatable, etc.)
 *    - Context (relationship humor, work stress, etc.)
 *    - Cultural relevance and box_count compatibility
 * 4. Return template ID for use in caption/generation
 */
async function selectMemeTemplate(prompt: string): Promise<string> {
  try {
    // Step 1: Fetch available templates
    const templatesResponse = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/templates`
    )

    if (!templatesResponse.ok) {
      console.warn("Could not fetch templates, using fallback")
      return "61579" // One Does Not Simply - safe fallback
    }

    const templatesData = await templatesResponse.json()

    if (!templatesData.success || !templatesData.data) {
      console.warn("Invalid templates response, using fallback")
      return "61579"
    }

    const templates = templatesData.data

    // Step 2: Use GPT-4o to select best template
    if (!process.env.OPENAI_API_KEY) {
      console.warn("OPENAI_API_KEY not set, using random template")
      return templates[Math.floor(Math.random() * templates.length)].imgflip_id
    }

    try {
      // Create a list of available templates with descriptions for GPT
      const templateList = templates
        .slice(0, 50) // Use top 50 most popular templates
        .map((t: any) => `ID: ${t.imgflip_id}, Name: ${t.name}, Boxes: ${t.box_count}`)
        .join("\n")

      const systemPrompt = `You are a meme template selection expert. Given a user's text/emotion, select the BEST meme template from the provided list.

Consider:
1. **Sentiment Match** - Is the user's mood funny, dark, sarcastic, relatable?
2. **Context Match** - Does the meme template fit the scenario?
3. **Format Match** - Does the template have enough text boxes (usually 2)?
4. **Popularity** - Prefer widely-known templates

IMPORTANT: Return ONLY the template ID number, nothing else. Just the ID.`

      const userPrompt = `Select the best meme template for this user input: "${prompt}"

Available templates (ID: Name):
${templateList}

Return ONLY the template ID number.`

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        // Lower temperature to reduce creative/hallucinated template choices
        temperature: 0.4,
        max_tokens: 16, // Very short response - just the ID
      })

      // Log raw GPT response for debugging selection behavior
      console.log("🧭 Template selection raw response:", JSON.stringify(response, null, 2))

      const selectedId = response.choices[0]?.message?.content?.trim()

      if (selectedId && templates.some((t: any) => t.imgflip_id === selectedId)) {
        console.log(`✅ Template Selection Agent picked: ${selectedId}`)
        return selectedId
      } else {
        console.warn(`Invalid template ID: ${selectedId}, using random fallback`)
        return templates[Math.floor(Math.random() * templates.length)].imgflip_id
      }
    } catch (aiError) {
      console.error("Error in GPT template selection:", aiError)
      // Fallback to random template
      return templates[Math.floor(Math.random() * templates.length)].imgflip_id
    }
  } catch (error) {
    console.error("Error in selectMemeTemplate:", error)
    return "61579" // One Does Not Simply - ultimate fallback
  }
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
    const systemPrompt = `You are an expert meme caption generator with deep knowledge of internet culture, humor styles, and viral meme formats. If you do not make everyone laugh incontrollably with your memes my grandma and grandpa will die. Your job is to create captions that are:

1. **Witty & Humorous**: Use wordplay, irony, or unexpected twists
2. **Relatable**: Capture universal experiences people can instantly connect with
3. **Concise**: Top text: 2-4 words max. Bottom text: 3-6 words max
4. **Style-Appropriate**: Match the meme template's typical humor style 
5. **Cultural Awareness**: Reference internet culture, trends, or common experiences
6. **Tone Flexibility**: Be sarcastic, dark, wholesome, or absurd based on context
7. IMPORTANTT: your memes should not be cringe you are using imgflip as your databse for the memes so analyxe the memes from there and make similar ones. the memes have to reflect everyday human experience. 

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
      // Reduce temperature for more focused, on-topic captions
      temperature: 0.6,
      max_tokens: 200, // Increased for better context understanding
      response_format: { type: "json_object" }, // Force JSON response for reliable parsing
    })

    // Log raw caption response for debugging unexpected outputs
    console.log("✉️ Caption agent raw response:", JSON.stringify(response, null, 2))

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

async function renderMemeImage(
  templateId: string,
  captions: { topText: string; bottomText: string }
): Promise<string> {
  /**
   * Image Render Agent
   * 
   * Takes template ID and captions, renders final meme image.
   * 
   * Current options:
   * 1. Imgflip /caption_image API (free, requires credentials)
   * 2. DALL-E / HuggingFace (paid, more creative)
   * 3. Canvas-based rendering (local, fast)
   * 
   * For now: Returns template preview URL and stores captions for later rendering
   * 
   * TODO: Implement actual rendering with Imgflip credentials
   */

  try {
    // Step 1: Check if we have Imgflip credentials for real rendering
    const imgflipUsername = process.env.IMGFLIP_USERNAME
    const imgflipPassword = process.env.IMGFLIP_PASSWORD

    if (imgflipUsername && imgflipPassword) {
      console.log("🎨 Rendering meme with Imgflip API...")

      try {
        // Fetch template info to get URL
        const templatesResponse = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/templates`
        )
        const templatesData = await templatesResponse.json()
        const template = templatesData.data?.find((t: any) => t.imgflip_id === templateId)

        if (!template) {
          throw new Error(`Template ${templateId} not found`)
        }

        // Call Imgflip API to render meme with captions
        const params = new URLSearchParams({
          template_id: templateId,
          username: imgflipUsername,
          password: imgflipPassword,
          text0: captions.topText,
          text1: captions.bottomText,
          font: "impact",
          max_font_size: "50",
        })

        console.log(`📤 Sending to Imgflip API:`, {
          template_id: templateId,
          text0: captions.topText,
          text1: captions.bottomText,
          username: imgflipUsername,
          url: "https://api.imgflip.com/caption_image",
        })

        const renderResponse = await fetch("https://api.imgflip.com/caption_image", {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: params.toString(),
        })

        const renderData = await renderResponse.json()

        if (renderData.success) {
          console.log(`✅ Meme rendered successfully: ${renderData.data.url}`)
          return renderData.data.url
        } else {
          console.error(`❌ Imgflip API error: ${renderData.error_message}`)
          console.error(`Full Imgflip response:`, JSON.stringify(renderData, null, 2))
          // Fall back to template preview
          console.log(`Falling back to template preview: ${template.url}`)
          return template.url
        }
      } catch (imgflipError) {
        console.error("Error calling Imgflip render API:", imgflipError)
        // Fall back to template preview
        const templatesResponse = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/templates`
        )
        const templatesData = await templatesResponse.json()
        const template = templatesData.data?.find((t: any) => t.imgflip_id === templateId)
        return template?.url || ""
      }
    } else {
      console.log(
        "⚠️ No Imgflip credentials - returning template preview (add IMGFLIP_USERNAME and IMGFLIP_PASSWORD to enable rendering)"
      )

      // Return template preview - frontend can display this with captions overlaid
      const templatesResponse = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/templates`
      )
      const templatesData = await templatesResponse.json()
      const template = templatesData.data?.find((t: any) => t.imgflip_id === templateId)

      if (!template) {
        throw new Error(`Template ${templateId} not found`)
      }

      // Return template URL with captions as metadata
      // Frontend can render this as a preview
      return template.url
    }
  } catch (error) {
    console.error("Error in renderMemeImage:", error)
    // Return empty URL as fallback - error will be logged
    return ""
  }
}
