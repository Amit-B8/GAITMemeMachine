import { type NextRequest, NextResponse } from "next/server"
// Template profile persistence disabled — using only transient agent-generated profiles
import OpenAI from "openai"

// Ensure Node runtime (OpenAI SDK + fetch usage)
export const runtime = "nodejs"

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

type MemeTemplate = {
  imgflip_id: string
  name: string
  box_count: number
  url: string
  width: number
  height: number
}

type TemplateProfile = {
  key: string
  match: string[]
  description?: string
  box_count: number
  layoutType: string
  semanticMapping: Record<string, string>
  mirrorPairs?: number[][]
  max_words_per_box?: number
  examples?: Array<{ scenario: string; captions: Record<string, string> }>
  confidence?: "high" | "medium" | "low"
  rationale?: string
  boxRoleCandidates?: Record<string, string[]>
}

/**
 * API Route: Generate meme from text prompt
 *
 * AI agents:
 * 1. Template Selection Agent - Choose appropriate meme template
 * 2. Template Profile Generator (Vision) - Generate semantic mapping (transient)
 * 3. Caption Agent - Generate witty captions
 * 4. Render Layout Agent (Vision) - Generate bounding boxes for multi-box templates
 * 5. Image Render Agent - Call Imgflip API
 */
export async function POST(request: NextRequest) {
  try {
    const { prompt } = await request.json()

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 })
    }

    console.log(`\n🎬 Starting meme generation for: "${prompt}"`)

    // Agent 1: Template Selection Agent (GPT-4o)
    const templateId = await selectMemeTemplate(prompt)
    console.log(`📋 Selected template ID: ${templateId}`)

    // Fetch template metadata for context-aware caption generation
    const templatesResponse = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/templates`
    )
    const templatesData = await templatesResponse.json()
    const template = templatesData.data?.find((t: any) => t.imgflip_id === templateId) as MemeTemplate | undefined

    if (!template) {
      throw new Error(`Template ${templateId} not found in available templates`)
    }

    console.log(`📋 Template metadata: ${template.name} (${template.box_count} text boxes)`)

    // Agent 2 + 3: Profile generator + Caption agent
    const { captions, profile } = await generateCaptions(prompt, template)
    console.log(`✏️ Generated captions:`, captions)
    if (profile?.layoutType) {
      console.log(`🧠 LayoutType detected: ${profile.layoutType}`)
    }
    if (profile?.semanticMapping) {
      console.log(`🧭 Semantic mapping:`, profile.semanticMapping)
    }

    // Agent 4 + 5: Render with Imgflip (with coordinate assist for >2 boxes)
    const imageUrl = await renderMemeImage(templateId, captions, template, profile)

    const meme = {
      templateId: templateId,
      templateName: template.name,
      boxCount: template.box_count,
      captions,
      imageUrl,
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

/**
 * Template Selection Agent
 */
async function selectMemeTemplate(prompt: string): Promise<string> {
  try {
    const templatesResponse = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/templates`
    )

    if (!templatesResponse.ok) {
      console.warn("Could not fetch templates, using fallback")
      return "61579"
    }

    const templatesData = await templatesResponse.json()

    if (!templatesData.success || !templatesData.data) {
      console.warn("Invalid templates response, using fallback")
      return "61579"
    }

    const templates = templatesData.data as MemeTemplate[]

    if (!process.env.OPENAI_API_KEY) {
      console.warn("OPENAI_API_KEY not set, using random template")
      return templates[Math.floor(Math.random() * templates.length)].imgflip_id
    }

    try {
      const templateList = templates
        .map((t: any) => `ID: ${t.imgflip_id}, Name: ${t.name}, Boxes: ${t.box_count}`)
        .join("\n")

      console.log(`📊 Selection agent has ${templates.length} templates available`)

      const systemPrompt = `You are a meme template selection expert. Given a user's text/emotion, select the BEST meme template from the provided list.

Consider:
1. Sentiment match
2. Context match
3. Format match (box_count)
4. Popularity

IMPORTANT: Return ONLY the template ID number, nothing else.`

      const userPrompt = `Select the best meme template for this user input: "${prompt}"

Available templates:
${templateList}

Return ONLY the template ID number.`

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.4,
        max_tokens: 16,
      })

      console.log("🧭 Template selection raw response:", JSON.stringify(response, null, 2))

      const selectedId = response.choices[0]?.message?.content?.trim()

      if (selectedId && templates.some((t) => t.imgflip_id === selectedId)) {
        console.log(`✅ Template Selection Agent picked: ${selectedId}`)
        return selectedId
      }

      console.warn(`Invalid template ID: ${selectedId}, using random fallback`)
      return templates[Math.floor(Math.random() * templates.length)].imgflip_id
    } catch (aiError) {
      console.error("Error in GPT template selection:", aiError)
      return templates[Math.floor(Math.random() * templates.length)].imgflip_id
    }
  } catch (error) {
    console.error("Error in selectMemeTemplate:", error)
    return "61579"
  }
}

/**
 * Generate a transient template profile via vision.
 * This is NOT persisted to disk.
 */
async function generateProfile(tpl: MemeTemplate): Promise<TemplateProfile | null> {
  if (!process.env.OPENAI_API_KEY) return null

  try {
    // Robust system prompt for layout/semantic mapping
    const sys = `You are a meme template layout analyst. Your job is to look at an Imgflip meme template image and produce a layout profile that enables perfect caption placement.

You MUST infer the semantic meaning of each text box by its visual position and the image’s storytelling logic, not by the Imgflip numbering order.

Return ONLY valid JSON in this exact top-level shape:
{
  "key": "<short-canonical-key>",
  "profile": {
    "key": "<same-as-key>",
    "match": ["<aliases>"],
    "description": "<how this template is used + tone>",
    "box_count": <integer>,
    "layoutType": "<topBottom|leftRight|handshake|sharedTrait|progression|multiPanel|centerFocus|unknown>",
    "semanticMapping": {"<role>": "text0|text1|text2|..."},
    "mirrorPairs": [[<i>,<j>]],
    "max_words_per_box": <integer>,
    "examples": [
      {
        "scenario": "<short scenario>",
        "captions": {"text0": "...", "text1": "..."}
      }
    ],
    "confidence": "<high|medium|low>",
    "rationale": "<1-3 lines describing WHY each role maps to that box>",
    "boxRoleCandidates": {
      "<role>": ["textX", "textY"]
    }
  }
}

CRITICAL rules:
1. You must analyze the image. Do not guess purely from template name.
2. Your semanticMapping must reflect the VISUAL story order, even if Imgflip’s internal indices are counterintuitive.
3. Prefer universal semantic roles over vague labels.
4. If the template visually implies two sides with a central common ground (hands, overlap, agreement), treat it as handshake/sharedTrait.

Handshake/sharedTrait required roles:
- leftEntity
- rightEntity
- sharedTrait

IMPORTANT:
Imgflip’s internal box numbering is sometimes non-intuitive. If uncertain, list your top 2 guesses in boxRoleCandidates with best guess first.

Return ONLY JSON. No markdown. No commentary.`

    const user = `Template name: "${tpl.name}"
Preview image URL: ${tpl.url}
Dimensions: ${tpl.width}x${tpl.height}px
Box count: ${tpl.box_count}

Analyze the image layout and map semantic roles to text indices.`

    const resp = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: sys },
        {
          role: "user",
          content: [
            { type: "text", text: user },
            { type: "image_url", image_url: { url: tpl.url } },
          ],
        },
      ],
      temperature: 0.2,
      max_tokens: 800,
      response_format: { type: "json_object" },
    })

    console.log("🧾 Generated transient profile raw response:", JSON.stringify(resp, null, 2))

    const content = resp.choices[0]?.message?.content
    if (!content) return null

    const parsed = JSON.parse(content)
    const profile: TemplateProfile = parsed.profile || parsed

    // Normalize minimal shape
    profile.key =
      profile.key ||
      parsed.key ||
      tpl.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")

    profile.box_count = profile.box_count || tpl.box_count || 2
    profile.match = profile.match || [tpl.name.toLowerCase()]
    profile.mirrorPairs = profile.mirrorPairs || []
    profile.examples = profile.examples || []
    profile.semanticMapping = profile.semanticMapping || {}
    profile.layoutType = profile.layoutType || "unknown"
    profile.max_words_per_box = profile.max_words_per_box || 6
    profile.boxRoleCandidates = profile.boxRoleCandidates || {}

    console.log(`🧾 Generated transient profile for template: ${profile.key}`)
    if (profile.semanticMapping && Object.keys(profile.semanticMapping).length > 0) {
      console.log(`   📍 Semantic mapping:`, profile.semanticMapping)
    }

    return profile
  } catch (err) {
    console.warn("Failed to generate profile:", err)
    return null
  }
}

/**
 * Caption Agent
 */
async function generateCaptions(
  prompt: string,
  template: MemeTemplate
): Promise<{ captions: Record<string, string>; profile: TemplateProfile | null }> {
  const boxCount = template.box_count || 2

  // Fallback captions helper
  const buildFallback = () => {
    const fallback: Record<string, string> = {}
    for (let i = 0; i < boxCount; i++) {
      fallback[`text${i}`] = i === 0 ? "WHEN YOU" : prompt.toUpperCase()
    }
    return fallback
  }

  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY not set, using fallback captions")
    return { captions: buildFallback(), profile: null }
  }

  try {
    // Always generate a transient profile for better non-sequential layouts
    const matchedProfile = await generateProfile(template)

    // Build JSON schema dynamically
    const textFields = Array.from(
      { length: boxCount },
      (_, i) => `"text${i}": "caption for box ${i + 1}"`
    ).join(", ")

    // Caption system prompt
    let systemPrompt = `You are an expert meme caption generator.

You are working with the "${template.name}" meme template, which has ${boxCount} text box(es).

Rules:
- Captions must work together as ONE coherent joke.
- Keep each box concise (1–6 words unless the layout demands slightly more).
- Match the template’s humor style.
- Return ONLY valid JSON with keys text0..text${boxCount - 1}.`

    let userPrompt = `Create captions for the "${template.name}" meme template for this scenario: "${prompt}"

Template details:
- Name: ${template.name}
- Box count: ${boxCount}
- Dimensions: ${template.width}x${template.height}px
- Preview URL: ${template.url}

Return JSON with exactly ${boxCount} fields:
{
  ${textFields}
}`

    // Inject profile guidance
    if (matchedProfile) {
      systemPrompt += `

Template-specific usage:
${matchedProfile.description || ""}

LayoutType: ${matchedProfile.layoutType}`

      if (matchedProfile.semanticMapping && Object.keys(matchedProfile.semanticMapping).length > 0) {
        const mappingDesc = Object.entries(matchedProfile.semanticMapping)
          .map(([role, idx]) => `- ${idx}: ${role}`)
          .join("\n")

        systemPrompt += `

CRITICAL SEMANTIC ROLES (based on visual layout):
${mappingDesc}

You MUST write captions that match these roles.

If layoutType is "handshake" or "sharedTrait":
- The sharedTrait/common ground MUST be a concise noun phrase.
- leftEntity and rightEntity should be short labels.
- The meme FAILS if sharedTrait reads like a side label.`

        // Add a tiny role example
        if (
          matchedProfile.layoutType === "handshake" ||
          matchedProfile.layoutType === "sharedTrait"
        ) {
          systemPrompt += `

Handshake example:
Scenario: "Cats and dogs both love food"
Possible structure:
leftEntity: "CATS"
sharedTrait: "LOVING FOOD"
rightEntity: "DOGS"`
        }
      }

      if (matchedProfile.mirrorPairs && matchedProfile.mirrorPairs.length > 0) {
        systemPrompt += `

Mirror rule: ${JSON.stringify(matchedProfile.mirrorPairs)}`
      }

      if (matchedProfile.examples && matchedProfile.examples.length > 0) {
        const ex = matchedProfile.examples[0]
        userPrompt += `

Example scenario: ${ex.scenario}
Example captions: ${JSON.stringify(ex.captions)}`
      }
    }

    // Add general few-shot examples for multi-box patterns
    systemPrompt += `

Few-shot formats:
- 2-box:
  {"text0":"I'LL REMEMBER","text1":"I DON'T"}
- 4-box progression:
  {"text0":"READ TUTORIAL","text1":"BUILD SMALL APP","text2":"SHIP MVP","text3":"BECOME OBSESSED"}`

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.2,
      max_tokens: 500,
      response_format: { type: "json_object" },
    })

    console.log("✉️ Caption agent raw response:", JSON.stringify(response, null, 2))

    const content = response.choices[0]?.message?.content
    if (!content) throw new Error("No response from OpenAI")

    const captions = JSON.parse(content) as Record<string, string>

    // Validate required fields exist
    for (let i = 0; i < boxCount; i++) {
      if (!captions[`text${i}`]) {
        throw new Error(`Missing text${i} in caption response`)
      }
    }

    // Normalize caps + trim
    const finalCaptions: Record<string, string> = {}
    for (let i = 0; i < boxCount; i++) {
      const key = `text${i}`
      finalCaptions[key] = (captions[key] || "").toUpperCase().trim()
    }

    // Mirror enforcement (only if explicitly defined)
    if (matchedProfile?.mirrorPairs?.length) {
      for (const pair of matchedProfile.mirrorPairs) {
        const [a, b] = pair
        const aKey = `text${a}`
        const bKey = `text${b}`
        if (finalCaptions[aKey]) {
          finalCaptions[bKey] = finalCaptions[aKey]
        }
      }
    }

    // Enforce max words per box
    const maxWords = matchedProfile?.max_words_per_box ?? 6
    for (let i = 0; i < boxCount; i++) {
      const key = `text${i}`
      let words = (finalCaptions[key] || "").split(/\s+/).filter(Boolean)
      if (words.length > maxWords) {
        words = words.slice(0, maxWords)
        finalCaptions[key] = words.join(" ")
      }
      finalCaptions[key] = finalCaptions[key].toUpperCase().trim()
    }

    console.log(`✅ Generated ${boxCount} captions:`, finalCaptions)

    return { captions: finalCaptions, profile: matchedProfile }
  } catch (error) {
    console.error("Error generating captions:", error)
    return { captions: buildFallback(), profile: null }
  }
}

/**
 * Render Layout Agent:
 * For multi-box templates, generate explicit bounding boxes so we DON'T rely
 * on Imgflip's internal text index ordering for unusual layouts.
 */
async function generateRenderBoxes(
  template: MemeTemplate,
  captions: Record<string, string>
): Promise<
  | {
      boxes: Array<{ text: string; x: number; y: number; width: number; height: number }>
      confidence?: "high" | "medium" | "low"
    }
  | null
> {
  if (!process.env.OPENAI_API_KEY) return null

  try {
    const boxCount = template.box_count || 2

    const sys = `You are a meme text box layout and rendering assistant.

You will receive:
- An Imgflip template image
- The template dimensions
- Captions for text0..textN

Your job:
1. Identify the most likely intended text regions in the image based on layout and meme convention.
2. Produce EXACTLY ${boxCount} bounding boxes with pixel coordinates.
3. Each box MUST include: text, x, y, width, height.
4. Coordinates must be integers within the image bounds.
5. The order of boxes you output will be the order used by the Imgflip API.

Important:
- Do NOT guess Imgflip internal numbering.
- Instead, place boxes based on VISUAL intent.
- For handshake/shared-trait layouts, ensure one box is placed at the central overlap/hand area.

Return ONLY valid JSON:
{
  "boxes": [
    {"text":"...", "x":0, "y":0, "width":0, "height":0}
  ],
  "confidence": "high|medium|low"
}`

    const user = `Template: "${template.name}"
Dimensions: ${template.width}x${template.height}
Box count: ${boxCount}

Captions:
${Array.from({ length: boxCount }, (_, i) => `text${i}: ${captions[`text${i}`] || ""}`).join("\n")}

Place each caption in the best matching visual region.`

    const resp = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: sys },
        {
          role: "user",
          content: [
            { type: "text", text: user },
            { type: "image_url", image_url: { url: template.url } },
          ],
        },
      ],
      temperature: 0.1,
      max_tokens: 600,
      response_format: { type: "json_object" },
    })

    const content = resp.choices[0]?.message?.content
    if (!content) return null

    const parsed = JSON.parse(content)
    const boxes = parsed.boxes

    if (!Array.isArray(boxes) || boxes.length !== boxCount) {
      console.warn("Render boxes agent returned invalid box array")
      return null
    }

    // Basic numeric sanitation
    const cleaned = boxes.map((b: any) => ({
      text: String(b.text ?? "").trim(),
      x: Math.max(0, Math.min(template.width - 1, Math.round(Number(b.x ?? 0)))),
      y: Math.max(0, Math.min(template.height - 1, Math.round(Number(b.y ?? 0)))),
      width: Math.max(1, Math.min(template.width, Math.round(Number(b.width ?? 50)))),
      height: Math.max(1, Math.min(template.height, Math.round(Number(b.height ?? 50)))),
    }))

    return { boxes: cleaned, confidence: parsed.confidence }
  } catch (err) {
    console.warn("Render boxes generation failed:", err)
    return null
  }
}

/**
 * Image Render Agent
 */
async function renderMemeImage(
  templateId: string,
  captions: Record<string, string>,
  templateMeta?: MemeTemplate,
  profile?: TemplateProfile | null
): Promise<string> {
  try {
    const imgflipUsername = process.env.IMGFLIP_USERNAME
    const imgflipPassword = process.env.IMGFLIP_PASSWORD

    // Fetch template if not provided
    let template = templateMeta
    if (!template) {
      const templatesResponse = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/templates`
      )
      const templatesData = await templatesResponse.json()
      template = templatesData.data?.find((t: any) => t.imgflip_id === templateId)
    }

    if (!template) throw new Error(`Template ${templateId} not found`)

    const boxCount = template.box_count || 2

    if (imgflipUsername && imgflipPassword) {
      console.log("🎨 Rendering meme with Imgflip API...")

      const params = new URLSearchParams({
        template_id: templateId,
        username: imgflipUsername,
        password: imgflipPassword,
      })

      // Use simple text0/text1 for 2-box classics
      if (boxCount === 2) {
        params.append("text0", captions.text0 || "")
        params.append("text1", captions.text1 || "")
        params.append("font", "impact")
        params.append("max_font_size", "50")
      }

      // For multi-box templates, try vision-assisted coordinate boxes first
      if (boxCount > 2) {
        const renderBoxes = await generateRenderBoxes(template, captions)

        if (renderBoxes?.boxes?.length === boxCount) {
          console.log("🧩 Using vision-assisted bounding boxes for multi-box render", {
            confidence: renderBoxes.confidence,
            layoutType: profile?.layoutType,
          })

          renderBoxes.boxes.forEach((b, i) => {
            params.append(`boxes[${i}][text]`, b.text)
            params.append(`boxes[${i}][x]`, String(b.x))
            params.append(`boxes[${i}][y]`, String(b.y))
            params.append(`boxes[${i}][width]`, String(b.width))
            params.append(`boxes[${i}][height]`, String(b.height))
          })
        } else {
          // Fallback to default ordering
          console.log("⚠️ Falling back to default multi-box ordering")
          for (let i = 0; i < boxCount; i++) {
            params.append(`boxes[${i}][text]`, captions[`text${i}`] || "")
          }
        }

        params.append("font", "impact")
        params.append("max_font_size", "50")
      }

      // Single-box edge case
      if (boxCount === 1) {
        params.append("text0", captions.text0 || "")
        params.append("font", "impact")
        params.append("max_font_size", "50")
      }

      console.log(`📤 Sending to Imgflip API:`, {
        template_id: templateId,
        box_count: boxCount,
        captions,
        url: "https://api.imgflip.com/caption_image",
        layoutType: profile?.layoutType,
      })

      const renderResponse = await fetch("https://api.imgflip.com/caption_image", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
      })

      const renderData = await renderResponse.json()

      if (renderData.success) {
        console.log(`✅ Meme rendered successfully: ${renderData.data.url}`)
        return renderData.data.url
      }

      console.error(`❌ Imgflip API error: ${renderData.error_message}`)
      console.error(`Full Imgflip response:`, JSON.stringify(renderData, null, 2))
      console.log(`Falling back to template preview: ${template.url}`)
      return template.url
    }

    console.log(
      "⚠️ No Imgflip credentials - returning template preview (add IMGFLIP_USERNAME and IMGFLIP_PASSWORD to enable rendering)"
    )
    return template.url
  } catch (error) {
    console.error("Error in renderMemeImage:", error)
    return ""
  }
}
