import { type NextRequest, NextResponse } from "next/server"
import OpenAI from "openai"

/**
 * NOTE:
 * - Template profile persistence is disabled.
 * - We generate transient, vision-derived profiles per request when needed.
 */

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"

type TemplateMeta = {
  imgflip_id: string
  name: string
  box_count: number
  url: string
  width: number
  height: number
}

type CaptionMap = Record<string, string>

/**
 * API Route: Generate meme from text prompt
 *
 * Agents:
 * 1. Template Selection Agent - Choose appropriate meme template
 * 2. Caption Agent - Generate witty captions
 * 3. Image Render Agent - Combine template + captions
 * 4. Nano Banana - Suggest alternative captions (future)
 */
export async function POST(request: NextRequest) {
  try {
    const { prompt } = await request.json()

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 })
    }

    console.log(`\n🎬 Starting meme generation for: "${prompt}"`)

    // Agent 1: Template Selection Agent
    const templateId = await selectMemeTemplate(prompt)
    console.log(`📋 Selected template ID: ${templateId}`)

    // Fetch template metadata for context-aware caption generation
    const templatesResponse = await fetch(`${BASE_URL}/api/templates`)
    const templatesData = await templatesResponse.json()
    const template: TemplateMeta | undefined = templatesData.data?.find(
      (t: any) => t.imgflip_id === templateId
    )

    if (!template) {
      throw new Error(`Template ${templateId} not found in available templates`)
    }

    console.log(`📋 Template metadata: ${template.name} (${template.box_count} text boxes)`) // eslint-disable-line no-console

    // Agent 2: Caption Agent
    const captions = await generateCaptions(prompt, template)
    console.log(`✏️ Generated captions:`, captions)

    // Agent 3: Image Render Agent
    const imageUrl = await renderMemeImage(templateId, captions, template.box_count)

    const meme = {
      templateId,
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
 *
 * Analyzes user prompt and selects the best meme template.
 */
async function selectMemeTemplate(prompt: string): Promise<string> {
  try {
    const templatesResponse = await fetch(`${BASE_URL}/api/templates`)

    if (!templatesResponse.ok) {
      console.warn("Could not fetch templates, using fallback")
      return "61579" // One Does Not Simply
    }

    const templatesData = await templatesResponse.json()

    if (!templatesData.success || !templatesData.data) {
      console.warn("Invalid templates response, using fallback")
      return "61579"
    }

    const templates: TemplateMeta[] = templatesData.data

    // No OpenAI key: random template
    if (!process.env.OPENAI_API_KEY) {
      console.warn("OPENAI_API_KEY not set, using random template")
      return templates[Math.floor(Math.random() * templates.length)].imgflip_id
    }

    try {
      const templateList = templates
        .map((t) => `ID: ${t.imgflip_id}, Name: ${t.name}, Boxes: ${t.box_count}`)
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
 * Vision/Profile Generator (Transient)
 *
 * Creates a layout profile with semanticMapping derived from the actual image.
 * Hardened for handshake/shared-trait templates where Imgflip numbering is non-intuitive.
 */
async function generateProfile(tpl: TemplateMeta): Promise<any | null> {
  if (!process.env.OPENAI_API_KEY) return null

  try {
    const sys = `
You are a meme template layout analyst. Your job is to look at an Imgflip meme template image and produce a layout profile that enables perfect caption placement.

You MUST infer the semantic meaning of each text box by its visual position and the image’s storytelling logic, not by the Imgflip numbering order.

Return ONLY valid JSON in this exact top-level shape:

{
  "key": "<short-canonical-key>",
  "profile": {
    "key": "<same-as-key>",
    "match": ["<aliases>", "<lowercase variants>", "<common shortenings>", "<unique tokens>"],
    "description": "<how this template is used + tone>",
    "box_count": <integer>,
    "layoutType": "<topBottom|leftRight|handshake|sharedTrait|progression|multiPanel|centerFocus|unknown>",
    "semanticMapping": {"<role>": "text0|text1|text2|..."},
    "mirrorPairs": [[<i>,<j>]],
    "max_words_per_box": <integer>,
    "examples": [
      { "scenario": "<short scenario>", "captions": {"text0": "...", "text1": "..."} }
    ],
    "confidence": "<high|medium|low>",
    "rationale": "<1–3 lines explaining why each role maps to that box>",
    "boxRoleCandidates": { "<role>": ["textX", "textY"] }
  }
}

CRITICAL RULES:
1. You must analyze the IMAGE, not just the name.
2. Semantic roles must reflect VISUAL position, not Imgflip numbering.
3. Prefer universal roles like leftEntity, rightEntity, sharedTrait.

HANDSHAKE/SHARED-TRAIT DETECTION:
If you see two agents facing each other with a central overlap/connection (hands, agreement, shared enemy, shared desire), treat this as layoutType="handshake" or "sharedTrait".

For handshake/sharedTrait templates, your semantic roles MUST include:
- leftEntity
- rightEntity
- sharedTrait

VISUAL ANCHORING:
- sharedTrait MUST map to the center/overlap area.
- leftEntity MUST map near the left-side character/object.
- rightEntity MUST map near the right-side character/object.

IGNORE Imgflip box numbering when deciding semantics. If unsure of numbering, include boxRoleCandidates for these roles.

Return ONLY valid JSON. No markdown. No commentary.
`

    const user = `Template name: "${tpl.name}"
Preview image URL: ${tpl.url}
Dimensions: ${tpl.width}x${tpl.height}px
Box count: ${tpl.box_count}

CAREFULLY ANALYZE THE IMAGE:
1. Identify the visual position of each text box (top, bottom, left, right, center, etc.)
2. Determine the semantic meaning of each position based on the image content
3. For templates with shared traits/handshakes, identify:
   - Which box represents the shared trait/connection (usually central overlap)
   - Which boxes represent individual entities (left/right)
4. Map semantic roles to imgflip indices (text0, text1, text2, etc.) even if numbering is counterintuitive
5. Identify the layoutType

Create the profile with accurate semanticMapping and helpful aliases in match.`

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
    if (!content) throw new Error("No content from profile generator")

    const parsed = typeof content === "string" ? JSON.parse(content) : content

    const key =
      parsed.key ||
      (parsed.profile && parsed.profile.key) ||
      (tpl.name || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")

    const profile = parsed.profile || parsed

    // Minimal normalization
    profile.key = profile.key || key
    profile.box_count = profile.box_count || tpl.box_count || 2
    profile.match = profile.match || [(tpl.name || "").toLowerCase()]
    profile.mirrorPairs = profile.mirrorPairs || []
    profile.examples = profile.examples || []
    profile.semanticMapping = profile.semanticMapping || {}
    profile.layoutType = profile.layoutType || "unknown"
    profile.max_words_per_box = profile.max_words_per_box || 6
    profile.boxRoleCandidates = profile.boxRoleCandidates || {}
    profile.confidence = profile.confidence || "medium"
    profile.rationale = profile.rationale || ""

    console.log(`🧾 Generated transient profile for template: ${profile.key}`)
    if (profile.semanticMapping && Object.keys(profile.semanticMapping).length > 0) {
      console.log("   📍 Semantic mapping:", profile.semanticMapping)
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
  template: TemplateMeta
): Promise<CaptionMap> {
  // No OpenAI key: simple fallback captions with correct keys
  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY not set, using fallback captions")
    const fallback: CaptionMap = {}
    for (let i = 0; i < (template.box_count || 1); i++) {
      fallback[`text${i}`] = i === 0 ? "WHEN YOU" : prompt.toUpperCase()
    }
    return fallback
  }

  try {
    // Persistence disabled — local in-memory map (empty for now)
    const templateProfiles: Record<string, any> = {}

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

    // Generate transient profile if none matched
    if (!matchedProfile) {
      const generated = await generateProfile(template)
      if (generated) matchedProfile = generated
    }

    const boxCount = Math.max(1, template.box_count || 1)
    const textFields = Array.from({ length: boxCount }, (_, i) =>
      `"text${i}": "caption for box ${i + 1}"`
    ).join(", ")

    let systemPrompt = `You are an expert meme caption generator with deep knowledge of internet culture, humor styles, and viral meme formats.

You are currently working with the "${template.name}" meme template, which has ${boxCount} text box(es).

Your job is to create captions that are:
1. Contextually perfect for this template
2. Witty & humorous
3. Relatable
4. Concise (most boxes 2–6 words)
5. Synergistic across boxes
6. Culturally aware
7. Tone-flexible

IMPORTANT: Return ONLY valid JSON with text0 through text${boxCount - 1} fields. No explanations, no markdown.`

    let userPrompt = `Create captions for the "${template.name}" meme template (${boxCount} text boxes) for this scenario: "${prompt}"

Template Details:
- Name: ${template.name}
- Number of text boxes: ${boxCount}
- Dimensions: ${template.width}x${template.height}px
- Image preview URL: ${template.url}

IMPORTANT: Look at the template image to understand where each text box is positioned. Pay special attention to shared trait/handshake templates.

Generate captions where each text box flows into the next to create a cohesive joke that matches the template's style and layout.

Return as JSON with exactly ${boxCount} text field(s):
{
  ${textFields}
}`

    // Inject profile guidance
    if (matchedProfile) {
      systemPrompt += `\n\nTemplate-specific guidance: ${matchedProfile.description || ""}`

      if (matchedProfile.semanticMapping) {
        const mapping = matchedProfile.semanticMapping
        const mappingDesc: string[] = []
        for (const [semanticRole, boxIndex] of Object.entries(mapping)) {
          mappingDesc.push(`- ${boxIndex}: ${semanticRole}`)
        }

        systemPrompt += `\n\nCRITICAL TEXT BOX SEMANTIC ROLES (based on visual analysis):\n${mappingDesc.join(
          "\n"
        )}\n\nYou MUST generate captions that match these semantic roles.`

        // Extra hardening for handshake/shared-trait
        if (matchedProfile.layoutType === "handshake" || matchedProfile.layoutType === "sharedTrait") {
          systemPrompt += `\n\nHandshake rule: The sharedTrait box is the MOST IMPORTANT. The meme fails if sharedTrait is not placed in the center/overlap role. Keep left/right entity labels short (1–3 words) and make sharedTrait a concise noun phrase (2–5 words).`
        }

        // Add a compact example when we can infer left/shared/right
        const sharedBox = Object.entries(mapping).find(([role]) => {
          const r = role.toLowerCase()
          return r.includes("shared") || r.includes("trait") || r.includes("center")
        })?.[1]
        const leftBox = Object.entries(mapping).find(([role]) => role.toLowerCase().includes("left"))?.[1]
        const rightBox = Object.entries(mapping).find(([role]) => role.toLowerCase().includes("right"))?.[1]

        if (sharedBox && leftBox && rightBox) {
          systemPrompt += `\n\nExample pattern (left/shared/right): ${leftBox}: "CATS", ${sharedBox}: "LOVING FOOD", ${rightBox}: "DOGS"`
        }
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

      if (matchedProfile.examples && matchedProfile.examples.length > 0) {
        const ex = matchedProfile.examples[0]
        userPrompt += `\n\nExample scenario: ${ex.scenario}`
        userPrompt += `\nExample captions: ${JSON.stringify(ex.captions)}`
      }
    }

    // A few compact few-shots for structure
    systemPrompt += `\n\nFew-shot examples:\n` +
      `Example 2-box: {"text0":"I'LL REMEMBER","text1":"I DON'T"}\n` +
      `Example 4-box plan: {"text0":"MAKE A GOAL","text1":"WRITE A PLAN","text2":"FORGET PLAN","text3":"FORGET PLAN"}\n` +
      `Example 3-box handshake note: The shared trait goes in the CENTER/OVERLAP box even if it is text0.`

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

    const captions = JSON.parse(content) as CaptionMap

    // Validate required fields
    for (let i = 0; i < boxCount; i++) {
      if (!captions[`text${i}`]) {
        throw new Error(`Missing text${i} in caption response`)
      }
    }

    // Normalize + uppercase
    const finalCaptions: CaptionMap = {}
    for (const [key, value] of Object.entries(captions)) {
      if (key.startsWith("text")) {
        finalCaptions[key] = String(value).toUpperCase().trim()
      }
    }

    // Enforce mirror pairs
    if (matchedProfile?.mirrorPairs) {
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
    const defaultMax = 6
    const maxWords = matchedProfile?.max_words_per_box || defaultMax

    for (const [key, val] of Object.entries(finalCaptions)) {
      if (!key.startsWith("text")) continue
      let words = (val || "").split(/\s+/).filter(Boolean)
      if (words.length > maxWords) {
        words = words.slice(0, maxWords)
        finalCaptions[key] = words.join(" ").toUpperCase().trim()
      }

      // Trim trailing punctuation
      try {
        finalCaptions[key] = finalCaptions[key].replace(/[\s\p{P}]+$/u, "")
      } catch {
        finalCaptions[key] = finalCaptions[key].replace(
          /[\s!"#\$%&'()*+,\-./:;<=>?@[\]^_`{|}~]+$/g,
          ""
        )
      }
    }

    console.log(`✅ Generated ${boxCount} captions:`, finalCaptions)
    return finalCaptions
  } catch (error) {
    console.error("Error generating captions:", error)

    // Safe fallback with correct keys
    const boxCount = Math.max(1, template.box_count || 1)
    const fallback: CaptionMap = {}
    for (let i = 0; i < boxCount; i++) {
      fallback[`text${i}`] = i === 0 ? "WHEN YOU" : prompt.toUpperCase()
    }
    return fallback
  }
}

/**
 * Image Render Agent
 */
async function renderMemeImage(
  templateId: string,
  captions: CaptionMap,
  boxCount: number
): Promise<string> {
  try {
    const imgflipUsername = process.env.IMGFLIP_USERNAME
    const imgflipPassword = process.env.IMGFLIP_PASSWORD

    // Fetch template info for preview/backup URL
    const templatesResponse = await fetch(`${BASE_URL}/api/templates`)
    const templatesData = await templatesResponse.json()
    const template: TemplateMeta | undefined = templatesData.data?.find(
      (t: any) => t.imgflip_id === templateId
    )

    if (!template) {
      throw new Error(`Template ${templateId} not found`)
    }

    if (imgflipUsername && imgflipPassword) {
      console.log("🎨 Rendering meme with Imgflip API...")

      const params = new URLSearchParams({
        template_id: templateId,
        username: imgflipUsername,
        password: imgflipPassword,
      })

      if (boxCount <= 1) {
        params.append("text0", captions.text0 || "")
      } else if (boxCount === 2) {
        params.append("text0", captions.text0 || "")
        params.append("text1", captions.text1 || "")
      } else {
        for (let i = 0; i < boxCount; i++) {
          params.append(`boxes[${i}][text]`, captions[`text${i}`] || "")
        }
      }

      params.append("font", "impact")
      params.append("max_font_size", "50")

      console.log("📤 Sending to Imgflip API:", {
        template_id: templateId,
        box_count: boxCount,
        captions,
        url: "https://api.imgflip.com/caption_image",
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
      console.error("Full Imgflip response:", JSON.stringify(renderData, null, 2))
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
