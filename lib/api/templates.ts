/**
 * Template Management Utilities
 * 
 * Handles fetching and caching meme templates from the API
 */

export interface MemeTemplate {
  id: string
  imgflip_id: string
  name: string
  url: string // Image URL for preview
  width: number
  height: number
  box_count: number // Number of text boxes available
}

let cachedTemplates: MemeTemplate[] | null = null

/**
 * Fetch meme templates from API
 * Uses client-side caching to minimize API calls
 */
export async function fetchMemeTemplates(): Promise<MemeTemplate[]> {
  // Return cached templates if available
  if (cachedTemplates) {
    console.log("📦 Using cached templates")
    return cachedTemplates
  }

  try {
    console.log("🔄 Fetching templates from API...")
    const response = await fetch("/api/templates")

    if (!response.ok) {
      throw new Error(`API returned ${response.status}`)
    }

    const data = await response.json()

    if (!data.success || !data.data) {
      throw new Error("Invalid API response")
    }

    cachedTemplates = data.data
    console.log(`✅ Fetched ${cachedTemplates.length} templates`)
    return cachedTemplates
  } catch (error) {
    console.error("❌ Failed to fetch templates:", error)
    throw error
  }
}

/**
 * Get a specific template by ID
 */
export function getTemplateById(
  templates: MemeTemplate[],
  templateId: string
): MemeTemplate | undefined {
  return templates.find((t) => t.imgflip_id === templateId)
}

/**
 * Get template preview image URL
 * Used to show users the blank template before adding text
 */
export function getTemplatePreviewUrl(template: MemeTemplate): string {
  return template.url
}

/**
 * Clear cached templates (useful for testing or refreshing)
 */
export function clearTemplateCache(): void {
  cachedTemplates = null
  console.log("🗑️ Template cache cleared")
}
