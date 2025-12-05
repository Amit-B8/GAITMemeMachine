import { type NextRequest, NextResponse } from "next/server"
// Template profile persistence disabled — using only transient agent-generated profiles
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
            const sys = `You are a meme templates expert with deep knowledge of meme layouts and text positioning. Given a meme template name and an image URL, you must carefully analyze the VISUAL LAYOUT of text boxes in the image to understand their positions and semantic meanings.

CRITICAL: You must analyze the ACTUAL VISUAL POSITIONS of text boxes in the image, not just rely on the template name or box count.

The profile MUST include:
- key: short lowercased canonical name
- match: array of aliases to detect this template by name
- description: explanation of template usage and tone
- box_count: integer
- semanticMapping: OBJECT mapping semantic roles to box indices (text0, text1, etc.). This is CRITICAL for proper caption placement. Examples:
  * For handshake/shared trait memes: {"leftText": "text0", "sharedTrait": "text1", "rightText": "text2"} OR {"leftText": "text1", "sharedTrait": "text0", "rightText": "text2"} (imgflip numbering may vary!)
  * For top/bottom: {"topText": "text0", "bottomText": "text1"}
  * For left/right: {"leftText": "text0", "rightText": "text1"}
  * For center-based: {"centerText": "text0", "surroundingText": "text1"}
- mirrorPairs: array of pairs of box indexes that should mirror (empty if none)
- layoutType: string describing the layout pattern (e.g., "topBottom", "leftRight", "handshake", "progression", "sharedTrait", "diagonal")
- examples: 1-2 examples with scenario and captions mapping to text0..textN
- max_words_per_box: integer
- optional: toneHints, roleHints

IMPORTANT: Look at the IMAGE carefully to determine where text boxes are positioned. For templates with shared traits (like handshakes), identify which box is the shared trait and which are the individual texts. The imgflip box numbering (text0, text1, text2) may NOT match the visual order - you must identify the semantic meaning of each box based on its visual position.

Return ONLY valid JSON: {"key":string, "profile":{...}}`;

            const user = `Template name: "${tpl.name}"
Preview image URL: ${tpl.url}
Dimensions: ${tpl.width}x${tpl.height}px
Box count: ${tpl.box_count}

CAREFULLY ANALYZE THE IMAGE:
1. Identify the visual position of each text box (top, bottom, left, right, center, etc.)
2. Determine the semantic meaning of each position based on the image content
3. For templates with shared traits (handshakes, agreements, etc.), identify:
   - Which box represents the shared trait/connection (usually in the center/overlap area)
   - Which boxes represent individual entities (usually on left/right or top/bottom)
4. Map semantic roles to imgflip box indices (text0, text1, text2, etc.) - remember imgflip's numbering may not match visual order!
5. Identify the layout pattern (handshake, topBottom, leftRight, progression, etc.)

Create the profile with accurate semanticMapping. Use concise aliases for 'match' that detect this template by name.`

            const resp = await openai.chat.completions.create({
              model: "gpt-4o",
              messages: [
                { role: "system", content: sys },
                { 
                  role: "user", 
                  content: [
                    { type: "text", text: user },
                    {
                      type: "image_url",
                      image_url: {
                        url: tpl.url,
                      },
                    },
                  ],
                },
              ],
              temperature: 0.2,
              max_tokens: 800, // Increased for more detailed semantic analysis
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
            profile.semanticMapping = profile.semanticMapping || {}
            profile.layoutType = profile.layoutType || "unknown"

            console.log(`🧾 Generated transient profile for template: ${key}`)
            if (profile.semanticMapping && Object.keys(profile.semanticMapping).length > 0) {
              console.log(`   📍 Semantic mapping:`, profile.semanticMapping)
            }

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

Your job is to create captions that are:
1. **Contextually Perfect**: Understand the specific layout and style of the "${template.name}" template and write text that fits its unique humor
2. **Witty & Humorous**: Use wordplay, irony, or unexpected twists appropriate for this specific meme format
3. **Relatable**: Capture universal experiences people can instantly connect with
4. **Concise**: Each text box should be 2-6 words max (vary by position)
5. **Synergistic**: All text boxes should work TOGETHER to create a cohesive joke, not independently
6. **Cultural Awareness**: Reference internet culture, trends, or common experiences
7. **Tone Flexibility**: Be sarcastic, dark, wholesome, or absurd based on context

IMPORTANT: Return ONLY valid JSON with text0 through text${template.box_count - 1} fields. No explanations, no markdown, just pure JSON.`

    let userPrompt = `Create captions for the "${template.name}" meme template (${template.box_count} text boxes) for this scenario: "${prompt}"

Template Details:
- Name: ${template.name}
- Number of text boxes: ${template.box_count}
- Dimensions: ${template.width}x${template.height}px
- Image preview URL: ${template.url}

IMPORTANT: Look at the template image to understand where each text box is positioned. Pay special attention to templates with shared traits or handshakes - the shared/common element should go in the center/overlap area, while individual elements go in their respective positions.

Generate captions where each text box flows into the next to create a cohesive joke that matches the "${template.name}" template's style and layout.

Return as JSON with exactly ${template.box_count} text field(s):
{
  ${textFields}
}`

    // If we have a matched profile, inject template-specific guidance and examples
    if (matchedProfile) {
      systemPrompt += `\n\nTemplate-specific guidance: ${matchedProfile.description || ""}`
      
      // CRITICAL: Add semantic mapping instructions if available
      if (matchedProfile.semanticMapping) {
        const mapping = matchedProfile.semanticMapping
        const mappingDesc: string[] = []
        
        // Build description of what each box should contain
        for (const [semanticRole, boxIndex] of Object.entries(mapping)) {
          mappingDesc.push(`- ${boxIndex}: ${semanticRole}`)
        }
        
        systemPrompt += `\n\nCRITICAL TEXT BOX SEMANTIC ROLES (based on visual analysis of template layout):\n${mappingDesc.join("\n")}\n\nYou MUST generate captions that match these semantic roles. For example:\n`
        
        // Add specific instructions based on layout type
        if (matchedProfile.layoutType === "handshake" || matchedProfile.layoutType === "sharedTrait") {
          const sharedBox = Object.entries(mapping).find(([role]) => role.toLowerCase().includes("shared") || role.toLowerCase().includes("trait") || role.toLowerCase().includes("center"))?.[1]
          const leftBox = Object.entries(mapping).find(([role]) => role.toLowerCase().includes("left"))?.[1]
          const rightBox = Object.entries(mapping).find(([role]) => role.toLowerCase().includes("right"))?.[1]
          
          if (sharedBox) {
            systemPrompt += `* The SHARED TRAIT/COMMON GROUND should go in ${sharedBox} - this is what connects the two entities (usually in the center/overlap area)\n`
          }
          if (leftBox && rightBox) {
            systemPrompt += `* The LEFT entity text goes in ${leftBox}\n`
            systemPrompt += `* The RIGHT entity text goes in ${rightBox}\n`
          }
          systemPrompt += `* Example: If scenario is "cats and dogs both love food", generate:\n`
          if (sharedBox && leftBox && rightBox) {
            systemPrompt += `  ${leftBox}: "CATS", ${sharedBox}: "LOVING FOOD", ${rightBox}: "DOGS"\n`
          }
        }
        
        systemPrompt += `\nRemember: Generate captions directly to the box indices (text0, text1, etc.) as specified above. The semantic mapping shows you what CONTENT should go in each box based on its visual position in the template.`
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
    // 3-box handshake/shared trait example (common pattern)
    fewShotExamples.push(`Example 3-box (handshake/shared trait):\nScenario: \"Cats and dogs both loving food\"\nResult (if text0=left, text1=shared, text2=right): {"text0":"CATS","text1":"LOVING FOOD","text2":"DOGS"}\nOR (if text0=shared, text1=left, text2=right): {"text0":"LOVING FOOD","text1":"CATS","text2":"DOGS"}\nNote: The shared trait goes in the CENTER/OVERLAP position, individual entities on sides.`)

    if (fewShotExamples.length > 0) {
      systemPrompt += `\n\nFew-shot examples to guide JSON format and tone:\n${fewShotExamples.join("\n\n")}`
    }

    const response = await openai.chat.completions.create({
      model: "gpt-4o", // Using GPT-4o for best quality captions
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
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
