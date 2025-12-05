import { type NextRequest, NextResponse } from "next/server"
// Template profile persistence disabled — using only transient agent-generated profiles
import OpenAI from "openai"
import sharp from "sharp"
import { createCanvas } from "@napi-rs/canvas"
import fetch from "node-fetch"

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

/**
 * Download and annotate template image with box indices
 * Returns base64 encoded image with text0, text1, etc. labels on each position
 */
async function annotateTemplateImage(templateUrl: string, boxCount: number): Promise<string> {
  try {
    console.log(`\n📐 Annotating template image with ${boxCount} text boxes...`)
    
    // Fetch the template image
    const response = await fetch(templateUrl)
    const buffer = await response.arrayBuffer()

    // Use sharp to get image metadata and create annotated version
    const image = sharp(Buffer.from(buffer))
    const metadata = await image.metadata()
    const width = metadata.width || 800
    const height = metadata.height || 600

    // Calculate grid positions for box labels
    const cols = boxCount <= 2 ? 1 : 2
    const rows = Math.ceil(boxCount / cols)
    const boxWidth = width / cols
    const boxHeight = height / rows

    // Create SVG with box index labels overlaid
    const svgBoxes = Array.from({ length: boxCount })
      .map((_, i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        const x = col * boxWidth + boxWidth / 2
        const y = row * boxHeight + boxHeight / 2

        return `
          <text x="${x}" y="${y}" 
            font-size="48" font-weight="bold" 
            text-anchor="middle" dominant-baseline="middle"
            fill="white" stroke="black" stroke-width="3"
            font-family="Arial, sans-serif">
            text${i}
          </text>
        `
      })
      .join("")

    // Log box layout
    console.log(`  Grid layout: ${cols}x${rows} (${boxWidth.toFixed(0)}x${boxHeight.toFixed(0)}px per box)`)
    for (let i = 0; i < boxCount; i++) {
      const col = i % cols
      const row = Math.floor(i / cols)
      console.log(`  📍 text${i}: Row ${row}, Col ${col}`)
    }

    const svg = `
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        ${svgBoxes}
      </svg>
    `

    // Composite the SVG onto the image
    const annotatedBuffer = await image
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
      .toBuffer()

    // Convert to base64 data URL
    console.log(`✅ Template image annotated successfully`)
    return `data:image/png;base64,${annotatedBuffer.toString("base64")}`
  } catch (err) {
    console.warn("❌ Failed to annotate template image:", err)
    // Return original URL if annotation fails
    return templateUrl
  }
}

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

    // Fetch template metadata (name, box_count, etc.) for context-aware caption generation
    const templatesResponse = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/templates`
    )
    const templatesData = await templatesResponse.json()
    const template = templatesData.data?.find((t: any) => t.imgflip_id === templateId)

    if (!template) {
      throw new Error(`Template ${templateId} not found in available templates`)
    }

    console.log(`📋 Template metadata: ${template.name} (${template.box_count} text boxes)`)

    // Agent 2: Caption Agent (GPT-4o) - Generates witty captions
    // Creates text based on prompt AND template style/box_count
    const captions = await generateCaptions(prompt, template)
    console.log(`✏️ Generated captions:`, captions)

    // Agent 3: Image Render Agent (Imgflip API or DALL-E)
    // Combines template + captions into final image
    const imageUrl = await renderMemeImage(templateId, captions, template.box_count)

    // Response with template metadata for frontend
    const meme = {
      templateId: templateId,
      templateName: template.name,
      boxCount: template.box_count,
      captions: captions,
      imageUrl: imageUrl,
      status: "template_selected_captions_generated",
      nextStep: "render_image",
      analysis: `Generated ${template.box_count}-box meme using "${template.name}" template based on: "${prompt}"`,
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
      // Create a list of available templates for GPT
      // Use ALL templates from Imgflip (typically 200+ available)
      const templateList = templates
        .map((t: any) => `ID: ${t.imgflip_id}, Name: ${t.name}, Boxes: ${t.box_count}`)
        .join("\n")
      
      const templateCount = templates.length
      console.log(`📊 Selection agent has ${templateCount} templates available`)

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

async function generateCaptions(
  prompt: string,
  template: { name: string; box_count: number; url: string; width: number; height: number }
): Promise<{ [key: string]: string }> {
  // Check if API key is configured
  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY not set, using fallback captions")
    const fallback: { [key: string]: string } = {}
    for (let i = 0; i < template.box_count; i++) {
      fallback[`text${i}`] = i === 0 ? "WHEN YOU" : prompt.toUpperCase()
    }
    return fallback
  }

  try {
    // Template profiles storage is disabled for now — generate profiles on-the-fly
    let templateProfiles: any = {}

    // Find a matching profile by checking if the template name contains any profile key
    const templateNameLower = (template.name || "").toLowerCase()
    let matchedProfile: any = null
    for (const key of Object.keys(templateProfiles)) {
      const profile = templateProfiles[key]
      const matches = (profile.match || []).some((m: string) => templateNameLower.includes(m))
      if (matches || templateNameLower.includes(key)) {
        matchedProfile = profile
        break
      }
    }

    // If no profile matched, generate one transiently (do NOT persist to disk)
    if (!matchedProfile) {
      try {
        const generated = await (async function generateProfile(tpl: any) {
          try {
            const sys = `You are a meme templates expert. Given a meme template name and an image URL, analyze the template layout and produce a machine-readable "profile" describing how captions should be generated for this template. The profile MUST include: a suggested canonical key (short lowercased name), an array of match aliases (short strings that help detect the template by name), a short description explaining the template usage and tone, the box_count (integer), a boxRoles array (CRITICAL: semantic role/meaning of each box, e.g. ["first thing", "second thing", "the result"] for a two-things-coming-together meme), an array of mirrorPairs (pairs of box indexes that should mirror each other) or empty array if none, an examples array with 1-2 examples (each with a short scenario string and captions array, captions should map to text0..textN), suggested max_words_per_box (integer), and optional toneHints (array of strings) and roleHints (array of role suggestions like ["teacher","student"]). Return ONLY valid JSON with these fields: {"key":string, "profile":{...}}`;

            const user = `Template name: "${tpl.name}"\nPreview image URL: ${tpl.url}\nDimensions: ${tpl.width}x${tpl.height}\nBox count: ${tpl.box_count}\n\nAnalyze the image and the template name, then produce the JSON profile described above. CRITICAL: For boxRoles, describe what each box semantically represents in the meme narrative (e.g., "thing A", "thing B", "combined result" or "setup", "buildup", "punchline"). If you cannot infer exact mirror pairs, return an empty array for mirrorPairs. Use concise aliases for 'match' that would detect this template from its name.`

            const resp = await openai.chat.completions.create({
              model: "gpt-4o",
              messages: [
                { role: "system", content: sys },
                { role: "user", content: user },
              ],
              temperature: 0.2,
              max_tokens: 400,
              response_format: { type: "json_object" },
            })

            console.log("🧾 Generated transient profile raw response:", JSON.stringify(resp, null, 2))

            const content = resp.choices[0]?.message?.content
            if (!content) throw new Error("No content from profile generator")

            // Parse profile result
            const parsed = typeof content === "string" ? JSON.parse(content) : content
            const key = parsed.key || (parsed.profile && parsed.profile.key) || tpl.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
            const profile = parsed.profile || parsed

            // Validate minimal shape
            profile.box_count = profile.box_count || tpl.box_count || 2
            profile.match = profile.match || [tpl.name.toLowerCase()]
            profile.mirrorPairs = profile.mirrorPairs || []
            profile.examples = profile.examples || []

            console.log(`🧾 Generated transient profile for template: ${key}`)

            return profile
          } catch (err) {
            console.warn("Failed to generate profile:", err)
            return null
          }
        })(template)

        if (generated) {
          matchedProfile = generated
        }
      } catch (err) {
        console.warn("Profile generation failed; continuing without a profile", err)
      }
    }
    // Build JSON schema dynamically based on box_count
    const textFields = Array.from({ length: template.box_count }, (_, i) => `"text${i}": "caption for box ${i + 1}"`).join(", ")

    // Create an optimized prompt that instructs GPT-4o to generate witty meme captions
    let systemPrompt = `You are an expert meme caption generator with deep knowledge of internet culture, humor styles, and viral meme formats.

You are currently working with the "${template.name}" meme template, which has ${template.box_count} text box(es).

CRITICAL: Text boxes in Imgflip are indexed sequentially (text0, text1, text2, etc.) and correspond to visual positions on the image from left-to-right, top-to-bottom. You MUST place captions in the correct box index that matches the visual layout AND the semantic role of that box.

Your job is to create captions that are:
1. **Semantically Correct**: Understand the ROLE/MEANING of each box (not just its position) and place captions that match that role
2. **Position-Aware**: Place each caption in the correct box index that matches the visual layout
3. **Contextually Perfect**: Understand the specific style of the "${template.name}" template and write text that fits its unique humor
4. **Witty & Humorous**: Use wordplay, irony, or unexpected twists appropriate for this specific meme format
5. **Relatable**: Capture universal experiences people can instantly connect with
6. **Concise**: Each text box should be 2-6 words max (vary by position)
7. **Synergistic**: All text boxes should work TOGETHER to create a cohesive joke based on their semantic roles

IMPORTANT: Return ONLY valid JSON with text0 through text${template.box_count - 1} fields. No explanations, no markdown, just pure JSON.`

    let userPrompt = `Create captions for the "${template.name}" meme template (${template.box_count} text boxes) for this scenario: "${prompt}"

Template Details:
- Name: ${template.name}
- Number of text boxes: ${template.box_count}
- Dimensions: ${template.width}x${template.height}px

IMPORTANT: The image below shows the meme template with text box indices labeled (text0, text1, text2, etc.). 
Each label indicates where that text box is positioned on the actual meme image.
Place your captions in the EXACT boxes shown, in the positions where you see the labels.

${
  matchedProfile && matchedProfile.boxRoles
    ? `SEMANTIC ROLES OF EACH BOX (critical for correct placement):\n${matchedProfile.boxRoles.map((role: string, i: number) => `  text${i}: ${role}`).join("\n")}\n`
    : ""
}

Generate captions where each caption is placed in its labeled box position AND matches the semantic role of that box, to create a cohesive joke.

Return as JSON with exactly ${template.box_count} text field(s):
{
  ${textFields}
}`

    // If we have a matched profile, inject template-specific guidance and examples
    if (matchedProfile) {
      systemPrompt += `\n\nTemplate-specific guidance: ${matchedProfile.description || ""}`
      if (matchedProfile.boxRoles && matchedProfile.boxRoles.length > 0) {
        systemPrompt += `\nSEMANTIC ROLES OF EACH BOX (CRITICAL for correct placement):\n${matchedProfile.boxRoles.map((role: string, i: number) => `  text${i}: ${role}`).join("\n")}`
      }
      if (matchedProfile.mirrorPairs && matchedProfile.mirrorPairs.length > 0) {
        systemPrompt += `\nRule: The following text boxes should mirror each other: ${JSON.stringify(
          matchedProfile.mirrorPairs
        )}`
      }
      if (matchedProfile.roleHints) {
        systemPrompt += `\nRole hints: ${JSON.stringify(matchedProfile.roleHints)}`
      } else if (matchedProfile.roles) {
        systemPrompt += `\nRole hints: ${JSON.stringify(matchedProfile.roles)}`
      }
      if (matchedProfile.toneHints) {
        systemPrompt += `\nTone hints: ${JSON.stringify(matchedProfile.toneHints)}`
      }

      // Include one example from the profile if available
      if (matchedProfile.examples && matchedProfile.examples.length > 0) {
        const ex = matchedProfile.examples[0]
        userPrompt += `\n\nExample (scenario): ${ex.scenario}`
        userPrompt += `\nExample captions: ${JSON.stringify(ex.captions)}`
      }
    }

    // Add general few-shot examples to help the model understand multi-box patterns
    const fewShotExamples: string[] = []
    // 4-box example (Gru/plan-like)
    fewShotExamples.push(`Example 4-box (Gru plan style):\nScenario: \"I keep postponing my goals\"\nResult: {"text0":"MAKE A GOAL","text1":"WRITE A PLAN","text2":"FORGET PLAN","text3":"FORGET PLAN"}`)
    // 4-box progression (Expanding brain)
    fewShotExamples.push(`Example 4-box (progression):\nScenario: \"Ways to learn programming\"\nResult: {"text0":"READ TUTORIAL","text1":"BUILD SMALL APP","text2":"CONTRIBUTE","text3":"CREATE FRAMEWORK"}`)
    // 2-box classic top/bottom
    fewShotExamples.push(`Example 2-box (classic top/bottom):\nScenario: \"When you forget the password\"\nResult: {"text0":"I'LL REMEMBER","text1":"I DON'T"}`)

    if (fewShotExamples.length > 0) {
      systemPrompt += `\n\nFew-shot examples to guide JSON format and tone:\n${fewShotExamples.join("\n\n")}`
    }

    // Create annotated template image showing box indices
    const annotatedImageUrl = await annotateTemplateImage(template.url, template.box_count)

    const response = await openai.chat.completions.create({
      model: "gpt-4o", // Using GPT-4o for best quality captions
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: userPrompt,
            },
            {
              type: "image_url",
              image_url: {
                url: annotatedImageUrl,
              },
            },
          ],
        },
      ],
      // Reduce temperature for more focused, on-topic captions
      temperature: 0.2,
      max_tokens: 500, // Increased for better context understanding
      response_format: { type: "json_object" }, // Force JSON response for reliable parsing
    })

    // Log raw caption response for debugging unexpected outputs
    console.log("✉️ Caption agent raw response:", JSON.stringify(response, null, 2))

    const content = response.choices[0]?.message?.content
    if (!content) {
      throw new Error("No response from OpenAI")
    }

    // Parse the JSON response
    const captions = JSON.parse(content) as { [key: string]: string }

    // Validate that we have all required text fields
    for (let i = 0; i < template.box_count; i++) {
      if (!captions[`text${i}`]) {
        throw new Error(`Missing text${i} in caption response`)
      }
    }

    // Uppercase all captions and trim
    const finalCaptions: { [key: string]: string } = {}
    for (const [key, value] of Object.entries(captions)) {
      if (key.startsWith("text")) {
        finalCaptions[key] = (value as string).toUpperCase().trim()
      }
    }

    // Log the caption assignments with context from the profile
    console.log(`\n📝 Caption assignments by text box:`)
    for (let i = 0; i < template.box_count; i++) {
      const boxRole = matchedProfile && matchedProfile.boxRoles && matchedProfile.boxRoles[i] ? `[${matchedProfile.boxRoles[i]}]` : ""
      const roleHint = matchedProfile && matchedProfile.roleHints && matchedProfile.roleHints[i] ? `(${matchedProfile.roleHints[i]})` : ""
      console.log(`  text${i} ${boxRole} ${roleHint}: "${finalCaptions[`text${i}`]}"`)
    }

    // Enforce profile rules post-hoc if a profile exists (e.g., mirror pairs)
    if (matchedProfile && matchedProfile.mirrorPairs) {
      for (const pair of matchedProfile.mirrorPairs) {
        const [a, b] = pair
        const aKey = `text${a}`
        const bKey = `text${b}`
        if (finalCaptions[aKey] && !finalCaptions[bKey]) {
          finalCaptions[bKey] = finalCaptions[aKey]
        } else if (finalCaptions[aKey] && finalCaptions[bKey]) {
          // If both exist but differ, prefer the first and mirror it
          finalCaptions[bKey] = finalCaptions[aKey]
        }
      }
    }

    // Deterministic post-processing: enforce max words per box and basic cleanup
    const defaultMax = 6
    const maxWords = (matchedProfile && matchedProfile.max_words_per_box) || defaultMax
    for (const [key, val] of Object.entries(finalCaptions)) {
      if (!key.startsWith("text")) continue
      let words = (val || "").split(/\s+/).filter(Boolean)
      if (words.length > maxWords) {
        words = words.slice(0, maxWords)
        finalCaptions[key] = words.join(" ")
      }
      // Ensure uppercase & trim after truncation
      finalCaptions[key] = (finalCaptions[key] || "").toUpperCase().trim()
      // Remove excessive punctuation at ends
      try {
        finalCaptions[key] = finalCaptions[key].replace(/[\s\p{P}]+$/u, "")
      } catch (e) {
        // Fallback for environments without Unicode property escapes: remove common trailing punctuation
        finalCaptions[key] = finalCaptions[key].replace(/[\s!"#\$%&'()*+,\-./:;<=>?@[\]^_`{|}~]+$/g, "")
      }
    }

    console.log(`✅ Generated ${template.box_count} captions:`, finalCaptions)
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
  captions: { [key: string]: string },
  boxCount: number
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
        })

        // Add text parameters based on box_count
        if (boxCount === 2) {
          // Standard top/bottom meme
          params.append("text0", captions.text0 || "")
          params.append("text1", captions.text1 || "")
        } else if (boxCount > 2) {
          // Multi-box meme: use Imgflip 'boxes' parameter
          // Format: boxes[0][text]=..., boxes[1][text]=...
          for (let i = 0; i < boxCount; i++) {
            const key = `boxes[${i}][text]`
            params.append(key, captions[`text${i}`] || "")
          }
        } else {
          // Single text box
          params.append("text0", captions.text0 || "")
        }

        // Add rendering options
        params.append("font", "impact")
        params.append("max_font_size", "50")

        console.log(`📤 Sending to Imgflip API:`, {
          template_id: templateId,
          box_count: boxCount,
          captions: captions,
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
