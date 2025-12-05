import { type NextRequest, NextResponse } from "next/server"
// Template profile persistence disabled — using only transient agent-generated profiles
import OpenAI from "openai"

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
 *
 * TODO: Implement the following AI agents:
 * 1. Template Selection Agent - Choose appropriate meme template
 * 2. Caption Agent - Generate witty captions ✅ IMPLEMENTED (now handshake-safe)
 * 3. Image Render Agent - Combine template + captions ✅ PARTIAL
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
    const templateId = await selectMemeTemplate(prompt)
    console.log(`📋 Selected template ID: ${templateId}`)

    // Fetch template metadata (name, box_count, etc.) for context-aware caption generation
    const templatesResponse = await fetch(`${BASE_URL}/api/templates`)
    const templatesData = await templatesResponse.json()
    const template: TemplateMeta | undefined = templatesData.data?.find(
      (t: any) => t.imgflip_id === templateId
    )

    if (!template) {
      throw new Error(`Template ${templateId} not found in available templates`)
    }

    console.log(`📋 Template metadata: ${template.name} (${template.box_count} text boxes)`)

    // Agent 2: Caption Agent (GPT-4o)
    const captions = await generateCaptions(prompt, template)
    console.log(`✏️ Generated captions:`, captions)

    // Agent 3: Image Render Agent (Imgflip API)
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

/**
 * Template Selection Agent
 *
 * Analyzes user prompt and selects the best meme template from Imgflip.
 */
async function selectMemeTemplate(prompt: string): Promise<string> {
  try {
    // Step 1: Fetch available templates
    const templatesResponse = await fetch(`${BASE_URL}/api/templates`)

    if (!templatesResponse.ok) {
      console.warn("Could not fetch templates, using fallback")
      return "61579" // One Does Not Simply - safe fallback
    }

    const templatesData = await templatesResponse.json()

    if (!templatesData.success || !templatesData.data) {
      console.warn("Invalid templates response, using fallback")
      return "61579"
    }

    const templates: TemplateMeta[] = templatesData.data

    // Step 2: Use GPT-4o to select best template
    if (!process.env.OPENAI_API_KEY) {
      console.warn("OPENAI_API_KEY not set, using random template")
      return templates[Math.floor(Math.random() * templates.length)].imgflip_id
    }

    try {
      const templateList = templates
        .map((t) => `ID: ${t.imgflip_id}, Name: ${t.name}, Boxes: ${t.box_count}`)
        .join("\n")

      const templateCount = templates.length
      console.log(`📊 Selection agent has ${templateCount} templates available`)

      const systemPrompt = `You are a meme template selection expert. Given a user's text/emotion, select the BEST meme template from the provided list.

Consider:
1. **Sentiment Match** - Is the user's mood funny, dark, sarcastic, relatable?
2. **Context Match** - Does the meme template fit the scenario?
3. **Format Match** - Does the template have enough text boxes?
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
        temperature: 0.4,
        max_tokens: 16,
      })

      console.log("🧭 Template selection raw response:", JSON.stringify(response, null, 2))

      const selectedId = response.choices[0]?.message?.content?.trim()

      if (selectedId && templates.some((t) => t.imgflip_id === selectedId)) {
        console.log(`✅ Template Selection Agent picked: ${selectedId}`)
        return selectedId
      } else {
        console.warn(`Invalid template ID: ${selectedId}, using random fallback`)
        return templates[Math.floor(Math.random() * templates.length)].imgflip_id
      }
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
 * Robust Vision/Profile-Generator System Prompt (NO HARDCODING)
 * Focused on non-sequential layouts like handshake/shared-trait.
 */
const PROFILE_SYS_PROMPT = `
You are a meme template layout analyst. Your job is to look at an Imgflip meme template image and produce a layout profile that enables correct caption placement.

You MUST infer the semantic meaning of each text box by its visual position and the image’s storytelling logic, NOT by Imgflip's internal numbering order.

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
3) Each semantic role MUST map to ONE distinct text index unless the template clearly repeats text.
4) Do NOT add mirrorPairs unless the template visually expects mirrored/parallel captions.

MANDATORY ANALYSIS STEPS:
A) Identify macro layout:
- topBottom: obvious top text area + bottom text area.
- leftRight: two distinct left and right label regions.
- handshake/sharedTrait: two sides/characters PLUS a central overlap/connection element.
- progression/multiPanel: sequential frames.
- centerFocus: central subject with surrounding labels.

B) Handshake/sharedTrait detection:
If the image shows two agents/objects with a CENTRAL connection/overlap (hands, agreement, shared pain, mutual enemy), set layoutType to "handshake" or "sharedTrait".

For handshake/sharedTrait, your semantic roles MUST include:
- leftEntity
- rightEntity
- sharedTrait

C) Visual anchoring for handshake/sharedTrait:
- sharedTrait belongs to the CENTRAL overlap/connection area.
- leftEntity belongs near the LEFT character/object.
- rightEntity belongs near the RIGHT character/object.

IMPORTANT: Imgflip numbering can be non-intuitive. If uncertain, include boxRoleCandidates listing your top two guesses for each handshake role.

D) Consistency check before finalizing:
- Verify that leftEntity, sharedTrait, rightEntity map to THREE DISTINCT boxes.
- If you cannot confidently identify the center overlap box, set confidence to "low" and provide boxRoleCandidates.

Return ONLY valid JSON. No markdown. No commentary.
`

/**
 * Generate a transient profile for this template using vision.
 * NO persistence, NO template-specific hardcoding.
 */
async function generateProfile(tpl: TemplateMeta): Promise<TemplateProfile | null> {
  try {
    if (!process.env.OPENAI_API_KEY) return null

    const user = `Template name: "${tpl.name}"
Preview image URL: ${tpl.url}
Dimensions: ${tpl.width}x${tpl.height}px
Box count: ${tpl.box_count}

CAREFULLY ANALYZE THE IMAGE:
1) Identify the visual location of EACH text region (top, bottom, left, right, center, panel order).
2) Determine the semantic meaning of those positions.
3) If this is handshake/shared-trait:
   - Identify LEFT entity area
   - Identify RIGHT entity area
   - Identify the CENTER overlap/connection area
4) Map semantic roles to Imgflip indices text0..textN.
5) Provide 1 short example consistent with your mapping.`

    const resp = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: PROFILE_SYS_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: user },
            { type: "image_url", image_url: { url: tpl.url } },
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
      tpl.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")

    const profile: TemplateProfile = parsed.profile || parsed

    // Normalize minimal shape
    profile.key = profile.key || key
    profile.box_count = profile.box_count || tpl.box_count || 2
    profile.match = profile.match || [tpl.name.toLowerCase()]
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
      console.log(`   📍 Semantic mapping:`, profile.semanticMapping)
    }

    return profile
  } catch (err) {
    console.warn("Failed to generate profile:", err)
    return null
  }
}

/**
 * Generic handshake safety:
 * If the profile claims handshake/sharedTrait, we empty mirrorPairs.
 * This prevents accidental duplication without hardcoding any template.
 */
function sanitizeMirrorPairs(profile: TemplateProfile | null): TemplateProfile | null {
  if (!profile) return profile
  if (profile.layoutType === "handshake" || profile.layoutType === "sharedTrait") {
    profile.mirrorPairs = []
  }
  return profile
}

/**
 * Caption-system prompt extension that enforces:
 * - semanticMapping adherence
 * - anti-duplication
 * - handshake strictness when applicable
 */
function handshakeAwareCaptionRules(matchedProfile: TemplateProfile | null) {
  const mapping = matchedProfile?.semanticMapping || {}
  const mappingDesc = Object.entries(mapping)
    .map(([role, box]) => `- ${box}: ${role}`)
    .join("\n")

  return `

--- TEMPLATE LAYOUT ENFORCEMENT ---
You MUST follow the semantic roles below (derived from visual layout):
${mappingDesc || "(No mapping provided)"}

ANTI-DUPLICATION RULES:
- Unless the template explicitly defines mirrorPairs, each text box MUST be semantically distinct.
- Do NOT repeat the same caption across boxes.
- If two boxes accidentally end up identical, rewrite the less important one.

Handshake/SharedTrait STRICT RULES (apply ONLY if layoutType is handshake/sharedTrait):
- leftEntity and rightEntity MUST be different labels.
- sharedTrait MUST be a distinct connecting idea (a short noun/verb phrase).
- Do NOT place sharedTrait text into left/right boxes.
- Do NOT place left/right entity labels into the sharedTrait box.
- Side labels should be 1–3 words. sharedTrait should be 2–6 words.

SELF-CHECK BEFORE YOU RESPOND:
1) Confirm that all required text0..textN fields exist.
2) Confirm that no two text fields are identical.
3) If layoutType is handshake/sharedTrait, confirm that leftEntity, sharedTrait, rightEntity are all distinct in meaning and length.

Return ONLY valid JSON with text0..textN.
`
}

/**
 * Caption Agent
 */
async function generateCaptions(prompt: string, template: TemplateMeta): Promise<CaptionMap> {
  const boxCount = Math.max(1, template.box_count || 1)

  // Check if API key is configured
  if (!process.env.OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY not set, using fallback captions")
    const fallback: CaptionMap = {}
    for (let i = 0; i < boxCount; i++) {
      fallback[`text${i}`] = i === 0 ? "WHEN YOU" : prompt.toUpperCase()
    }
    return fallback
  }

  try {
    // Template profiles storage is disabled for now — generate profiles on-the-fly
    const templateProfiles: Record<string, TemplateProfile> = {}

    // Find a matching profile by checking if the template name contains any profile key
    const templateNameLower = (template.name || "").toLowerCase()
    let matchedProfile: TemplateProfile | null = null

    for (const key of Object.keys(templateProfiles)) {
      const profile = templateProfiles[key]
      const matches = (profile.match || []).some((m: string) => templateNameLower.includes(m))
      if (matches || templateNameLower.includes(key)) {
        matchedProfile = profile
        break
      }
    }

    // If no profile matched, generate one transiently (do NOT persist)
    if (!matchedProfile) {
      matchedProfile = await generateProfile(template)
    }

    matchedProfile = sanitizeMirrorPairs(matchedProfile)

    // Build JSON schema dynamically based on box_count
    const textFields = Array.from({ length: boxCount }, (_, i) => `"text${i}": "caption for box ${i + 1}"`).join(
      ", "
    )

    // Base caption prompt
    let systemPrompt = `You are an expert meme caption generator with deep knowledge of internet culture, humor styles, and viral meme formats.

You are currently working with the "${template.name}" meme template, which has ${boxCount} text box(es).

Your job is to create captions that are:
1. **Contextually Perfect**: Understand the specific layout and style of the "${template.name}" template and write text that fits its unique humor
2. **Witty & Humorous**: Use wordplay, irony, or unexpected twists appropriate for this specific meme format
3. **Relatable**: Capture universal experiences people can instantly connect with
4. **Concise**: Each text box should be short and punchy
5. **Synergistic**: All text boxes should work TOGETHER to create a cohesive joke

IMPORTANT: Return ONLY valid JSON with text0 through text${boxCount - 1} fields. No explanations, no markdown, just pure JSON.`

    let userPrompt = `Create captions for the "${template.name}" meme template (${boxCount} text boxes) for this scenario: "${prompt}"

Template Details:
- Name: ${template.name}
- Number of text boxes: ${boxCount}
- Dimensions: ${template.width}x${template.height}px
- Image preview URL: ${template.url}

IMPORTANT: Look at the template image to understand where each text box is positioned.

Return as JSON with exactly ${boxCount} text field(s):
{
  ${textFields}
}`

    // If we have a matched profile, inject template-specific guidance and examples
    if (matchedProfile) {
      systemPrompt += `\n\nTemplate-specific guidance: ${matchedProfile.description || ""}`

      // CRITICAL: Add semantic mapping instructions if available
      if (matchedProfile.semanticMapping && Object.keys(matchedProfile.semanticMapping).length > 0) {
        const mapping = matchedProfile.semanticMapping
        const mappingDesc: string[] = []

        for (const [semanticRole, boxIndex] of Object.entries(mapping)) {
          mappingDesc.push(`- ${boxIndex}: ${semanticRole}`)
        }

        systemPrompt += `\n\nCRITICAL TEXT BOX SEMANTIC ROLES (based on visual analysis of template layout):\n${mappingDesc.join(
          "\n"
        )}\n\nYou MUST generate captions that match these semantic roles.`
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
        userPrompt += `\n\nExample (scenario): ${ex.scenario}`
        userPrompt += `\nExample captions: ${JSON.stringify(ex.captions)}`
      }

      // Add strict anti-dup + handshake rules
      systemPrompt += handshakeAwareCaptionRules(matchedProfile)
    }

    // Few-shot examples (avoid ambiguous handshake ordering examples)
    systemPrompt += `\n\nFew-shot examples to guide JSON format and tone:
Example 4-box (plan style):
Scenario: "I keep postponing my goals"
Result: {"text0":"MAKE A GOAL","text1":"WRITE A PLAN","text2":"FORGET PLAN","text3":"FORGET PLAN"}

Example 4-box (progression):
Scenario: "Ways to learn programming"
Result: {"text0":"READ TUTORIAL","text1":"BUILD SMALL APP","text2":"CONTRIBUTE","text3":"CREATE FRAMEWORK"}

Example 2-box (classic):
Scenario: "When you forget the password"
Result: {"text0":"I'LL REMEMBER","text1":"I DON'T"}`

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
    if (!content) {
      throw new Error("No response from OpenAI")
    }

    // Parse the JSON response
    const captions = JSON.parse(content) as CaptionMap

    // Validate that we have all required text fields
    for (let i = 0; i < boxCount; i++) {
      if (!captions[`text${i}`]) {
        throw new Error(`Missing text${i} in caption response`)
      }
    }

    // Uppercase all captions and trim
    const finalCaptions: CaptionMap = {}
    for (const [key, value] of Object.entries(captions)) {
      if (key.startsWith("text")) {
        finalCaptions[key] = String(value).toUpperCase().trim()
      }
    }

    // Enforce profile rules post-hoc if a profile exists (e.g., mirror pairs)
    if (matchedProfile && matchedProfile.mirrorPairs && matchedProfile.mirrorPairs.length > 0) {
      for (const pair of matchedProfile.mirrorPairs) {
        const [a, b] = pair
        const aKey = `text${a}`
        const bKey = `text${b}`
        if (finalCaptions[aKey]) {
          finalCaptions[bKey] = finalCaptions[aKey]
        }
      }
    }

    // Deterministic post-processing: enforce max words per box and basic cleanup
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

    // Fallback to simple captions if AI fails (SHAPE-SAFE)
    const fallback: CaptionMap = {}
    for (let i = 0; i < boxCount; i++) {
      fallback[`text${i}`] = i === 0 ? "WHEN YOU" : prompt.toUpperCase()
    }
    return fallback
  }
}

/**
 * Image Render Agent
 *
 * Takes template ID and captions, renders final meme image.
 */
async function renderMemeImage(
  templateId: string,
  captions: CaptionMap,
  boxCount: number
): Promise<string> {
  try {
    const imgflipUsername = process.env.IMGFLIP_USERNAME
    const imgflipPassword = process.env.IMGFLIP_PASSWORD

    // Fetch template info to get URL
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

      // Add text parameters based on box_count
      if (boxCount === 2) {
        params.append("text0", captions.text0 || "")
        params.append("text1", captions.text1 || "")
      } else if (boxCount > 2) {
        for (let i = 0; i < boxCount; i++) {
          params.append(`boxes[${i}][text]`, captions[`text${i}`] || "")
        }
      } else {
        params.append("text0", captions.text0 || "")
      }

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
        console.log(`Falling back to template preview: ${template.url}`)
        return template.url
      }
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
