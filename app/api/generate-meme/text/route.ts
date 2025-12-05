import { type NextRequest, NextResponse } from "next/server"
import OpenAI from "openai"

/**
 * Text-to-meme route
 *
 * Key goals of this version:
 * 1) Remove any accidental assumptions that templates are sequential.
 * 2) Strengthen the vision/profile generator prompt for non-sequential layouts
 *    (handshake/shared-trait, left/right, center-focus).
 * 3) Ensure caption fallbacks ALWAYS return text0..textN keys.
 * 4) Keep everything generic — no template-specific hardcoding.
 */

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

type TemplateProfile = {
  key?: string
  match?: string[]
  description?: string
  box_count?: number
  layoutType?:
    | "topBottom"
    | "leftRight"
    | "handshake"
    | "sharedTrait"
    | "progression"
    | "multiPanel"
    | "centerFocus"
    | "unknown"
  semanticMapping?: Record<string, string>
  mirrorPairs?: number[][]
  max_words_per_box?: number
  examples?: Array<{ scenario: string; captions: Record<string, string> }>
  toneHints?: any
  roleHints?: any
  roles?: any
  confidence?: "high" | "medium" | "low"
  rationale?: string
  boxRoleCandidates?: Record<string, string[]>
}

/**
 * API Route: Generate meme from text prompt
 */
export async function POST(request: NextRequest) {
  try {
    const { prompt } = await request.json()

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 })
    }

    console.log(`\n🎬 Starting meme generation for: "${prompt}"`)

    // Agent 1: Template Selection
    const templateId = await selectMemeTemplate(prompt)
    console.log(`📋 Selected template ID: ${templateId}`)

    // Fetch template metadata
    const templatesResponse = await fetch(`${BASE_URL}/api/templates`)
    const templatesData = await templatesResponse.json()
    const template: TemplateMeta | undefined = templatesData.data?.find(
      (t: any) => t.imgflip_id === templateId
    )

    if (!template) {
      throw new Error(`Template ${templateId} not found in available templates`)
    }

    console.log(`📋 Template metadata: ${template.name} (${template.box_count} text boxes)`) // eslint-disable-line no-console

    // Agent 2: Captions
    const captions = await generateCaptions(prompt, template)
    console.log("✏️ Generated captions:", captions)

    // Agent 3: Render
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

    console.log("✅ Meme generation complete\n")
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
 * This is the critical fix for non-sequential templates.
 * It forces layout classification and placement by visual anchoring.
 */
async function generateProfile(template: TemplateMeta): Promise<TemplateProfile | null> {
  if (!process.env.OPENAI_API_KEY) return null

  try {
    const sys = `
You are a meme template layout analyst. Your job is to look at an Imgflip meme template image and produce a layout profile that enables correct caption placement.

You MUST infer the semantic meaning of each text box by its visual position and the image’s storytelling logic, NOT by Imgflip's numbering order.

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
    "rationale": "<1–3 lines explaining role-to-box decisions>",
    "boxRoleCandidates": { "<role>": ["textX", "textY"] }
  }
}

CRITICAL RULES:
1) You must analyze the IMAGE. Do not guess purely from the name.
2) Your semanticMapping must reflect VISUAL story order.
3) Prefer universal roles over vague labels.

MANDATORY ANALYSIS STEPS:
A) Identify macro layout:
- topBottom
- leftRight
- handshake/sharedTrait
- progression/multiPanel
- centerFocus

B) Handshake/sharedTrait detection:
If the image shows two agents/objects with a CENTRAL connection/overlap (hands, agreement, shared pain, mutual enemy), set layoutType="handshake" or "sharedTrait".

For handshake/sharedTrait, your roles MUST include:
- leftEntity
- rightEntity
- sharedTrait

C) Visual anchoring:
- sharedTrait belongs to the CENTRAL overlap/connection area.
- leftEntity belongs near the LEFT character/object.
- rightEntity belongs near the RIGHT character/object.

D) Imgflip numbering ambiguity:
If you suspect numbering is non-intuitive, include boxRoleCandidates for handshake roles.

Return ONLY valid JSON. No markdown. No commentary.
`

    const user = `Template name: "${template.name}"
Preview image URL: ${template.url}
Dimensions: ${template.width}x${template.height}px
Box count: ${template.box_count}

CAREFULLY ANALYZE THE IMAGE:
1. Identify where each box visually sits (top, bottom, left, right, center, panel order).
2. Determine what each position MEANS in the visual story.
3. If it is a shared trait/handshake format:
   - Identify the CENTER overlap role.
   - Identify LEFT and RIGHT entity roles.
4. Map those roles to Imgflip indices text0..textN.
5. Provide 1 short example matching your mapping.
`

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
      temperature: 0.2,
      max_tokens: 900,
      response_format: { type: "json_object" },
    })

    console.log("🧾 Generated transient profile raw response:", JSON.stringify(resp, null, 2))

    const content = resp.choices[0]?.message?.content
    if (!content) throw new Error("No content from profile generator")

    const parsed = JSON.parse(content)

    const key =
      parsed.key ||
      parsed.profile?.key ||
      (template.name || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")

    const profile: TemplateProfile = parsed.profile || parsed

    // Normalize minimal shape
    profile.key = profile.key || key
    profile.box_count = profile.box_count || template.box_count || 2
    profile.match = profile.match || [(template.name || "").toLowerCase()]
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
 * Ensures the profile contains the minimal handshake/sharedTrait roles
 * when the layoutType indicates such a pattern.
 *
 * This is NOT template hardcoding — it's a generic structural validation.
 */
function normalizeSemanticMapping(profile: TemplateProfile | null, template: TemplateMeta): TemplateProfile | null {
  if (!profile) return null

  const mapping = profile.semanticMapping || {}
  const lt = profile.layoutType

  // Only validate/repair for handshake/sharedTrait patterns
  if (lt === "handshake" || lt === "sharedTrait") {
    const hasLeft = !!mapping.leftEntity || !!mapping.leftText
    const hasRight = !!mapping.rightEntity || !!mapping.rightText
    const hasShared = !!mapping.sharedTrait || !!mapping.centerText || !!mapping.sharedText

    // If the vision model forgot these roles entirely, keep mapping as-is,
    // but downgrade confidence rather than inventing a hardcoded map.
    if (!hasLeft || !hasRight || !hasShared) {
      profile.confidence = "low"
    }
  }

  profile.semanticMapping = mapping
  return profile
}

/**
 * Caption Agent
 *
 * IMPORTANT FIXES:
 * - Always returns text0..textN
 * - Stronger semantic enforcement when profile exists
 * - Removes ambiguous handshake few-shot that suggested multiple index orders
 */
async function generateCaptions(prompt: string, template: TemplateMeta): Promise<CaptionMap> {
  const boxCount = Math.max(1, template.box_count || 1)

  // No API key fallback
  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY not set, using fallback captions")
    const fallback: CaptionMap = {}
    for (let i = 0; i < boxCount; i++) {
      fallback[`text${i}`] = i === 0 ? "WHEN YOU" : prompt.toUpperCase()
    }
    return fallback
  }

  try {
    // Persistence disabled (empty map for future expansion)
    const templateProfiles: Record<string, TemplateProfile> = {}

    const templateNameLower = (template.name || "").toLowerCase()
    let matchedProfile: TemplateProfile | null = null

    // If you later add transient presets in memory, this will detect them
    for (const key of Object.keys(templateProfiles)) {
      const profile = templateProfiles[key]
      const matches = (profile.match || []).some((m) => templateNameLower.includes(m))
      if (matches || templateNameLower.includes(key)) {
        matchedProfile = profile
        break
      }
    }

    // Generate vision-derived profile if none
    if (!matchedProfile) {
      matchedProfile = await generateProfile(template)
    }

    matchedProfile = normalizeSemanticMapping(matchedProfile, template)

    const textFields = Array.from({ length: boxCount }, (_, i) =>
      `"text${i}": "caption for box ${i + 1}"`
    ).join(", ")

    let systemPrompt = `You are an expert meme caption generator.

You are working with the "${template.name}" meme template, which has ${boxCount} text box(es).

Your job is to create captions that are:
1) Contextually correct for this specific template
2) Witty & humorous
3) Relatable
4) Concise
5) Cohesive across boxes

IMPORTANT: Return ONLY valid JSON with text0 through text${boxCount - 1}. No explanations.`

    let userPrompt = `Create captions for the "${template.name}" meme template (${boxCount} text boxes) for this scenario: "${prompt}"

Template Details:
- Name: ${template.name}
- Number of text boxes: ${boxCount}
- Dimensions: ${template.width}x${template.height}px
- Image preview URL: ${template.url}

Return as JSON with exactly ${boxCount} fields:
{
  ${textFields}
}`

    // Inject profile guidance if available
    if (matchedProfile) {
      systemPrompt += `\n\nTemplate-specific guidance: ${matchedProfile.description || ""}`

      const mapping = matchedProfile.semanticMapping || {}

      if (Object.keys(mapping).length > 0) {
        const mappingDesc: string[] = []
        for (const [role, box] of Object.entries(mapping)) {
          mappingDesc.push(`- ${box}: ${role}`)
        }

        systemPrompt += `\n\nCRITICAL SEMANTIC ROLES (based on visual layout):\n${mappingDesc.join(
          "\n"
        )}\n\nYou MUST fill each referenced text index with content that matches its role.`

        if (matchedProfile.layoutType === "handshake" || matchedProfile.layoutType === "sharedTrait") {
          systemPrompt += `\n\nHandshake/SharedTrait rule: The sharedTrait belongs in the CENTER/OVERLAP role. The meme fails if sharedTrait is not the central connection. Keep left/right entity labels short (1–3 words) and make sharedTrait a concise noun phrase (2–6 words).`
        }
      }

      if (matchedProfile.mirrorPairs && matchedProfile.mirrorPairs.length > 0) {
        systemPrompt += `\nMirror rule: ${JSON.stringify(matchedProfile.mirrorPairs)}`
      }

      if (matchedProfile.toneHints) {
        systemPrompt += `\nTone hints: ${JSON.stringify(matchedProfile.toneHints)}`
      }

      if (matchedProfile.roleHints) {
        systemPrompt += `\nRole hints: ${JSON.stringify(matchedProfile.roleHints)}`
      } else if (matchedProfile.roles) {
        systemPrompt += `\nRole hints: ${JSON.stringify(matchedProfile.roles)}`
      }

      if (matchedProfile.examples && matchedProfile.examples.length > 0) {
        const ex = matchedProfile.examples[0]
        userPrompt += `\n\nExample scenario: ${ex.scenario}`
        userPrompt += `\nExample captions: ${JSON.stringify(ex.captions)}`
      }
    }

    // Few-shot examples (NO ambiguous handshake index order)
    systemPrompt += `\n\nFormat examples:\n` +
      `2-box: {"text0":"I'LL REMEMBER","text1":"I DON'T"}\n` +
      `4-box plan: {"text0":"MAKE A GOAL","text1":"WRITE A PLAN","text2":"FORGET PLAN","text3":"FORGET PLAN"}`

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

    // Validate required indices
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

    // Mirror pairs enforcement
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

    // Max words enforcement
    const defaultMax = 6
    const maxWords = matchedProfile?.max_words_per_box || defaultMax

    for (const [key, val] of Object.entries(finalCaptions)) {
      if (!key.startsWith("text")) continue
      let words = (val || "").split(/\s+/).filter(Boolean)
      if (words.length > maxWords) {
        words = words.slice(0, maxWords)
        finalCaptions[key] = words.join(" ")
      }
      finalCaptions[key] = (finalCaptions[key] || "").toUpperCase().trim()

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

    // FIXED fallback: always text0..textN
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

    // Fetch template info for preview fallback
    const templatesResponse = await fetch(`${BASE_URL}/api/templates`)
    const templatesData = await templatesResponse.json()
    const template: TemplateMeta | undefined = templatesData.data?.find(
      (t: any) => t.imgflip_id === templateId
    )

    if (!template) throw new Error(`Template ${templateId} not found`)

    if (imgflipUsername && imgflipPassword) {
      console.log("🎨 Rendering meme with Imgflip API...")

      const params = new URLSearchParams({
        template_id: templateId,
        username: imgflipUsername,
        password: imgflipPassword,
      })

      // IMPORTANT:
      // We do NOT assume semantic order here.
      // The captions object is keyed by Imgflip indices text0..textN.
      // The caption agent is responsible for placing correct content into those indices.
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
