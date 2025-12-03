import { type NextRequest, NextResponse } from "next/server"

// Cache for meme templates to avoid hitting Imgflip API too often
let templateCache: any = null
let cacheTimestamp = 0
const CACHE_DURATION = 24 * 60 * 60 * 1000 // 24 hours in milliseconds

/**
 * GET /api/templates
 * 
 * Fetches meme templates from Imgflip API and caches them locally.
 * Returns an array of meme templates with:
 * - id: Template ID for Imgflip API
 * - name: Template name
 * - url: URL to the blank template image
 * - width/height: Image dimensions
 * - box_count: Number of text boxes available
 * 
 * This is used by:
 * 1. Template Selection Agent - to pick best template for user prompt
 * 2. Frontend - to display available templates
 */
export async function GET(request: NextRequest) {
  try {
    // Check if cache is still valid
    const now = Date.now()
    if (templateCache && (now - cacheTimestamp) < CACHE_DURATION) {
      console.log("✅ Returning cached templates")
      return NextResponse.json({
        success: true,
        data: templateCache,
        source: "cache",
        cached: true,
      })
    }

    console.log("📡 Fetching fresh templates from Imgflip API...")
    
    // Fetch from Imgflip API (free endpoint, no auth needed)
    const response = await fetch("https://api.imgflip.com/get_memes")
    
    if (!response.ok) {
      throw new Error(`Imgflip API returned ${response.status}`)
    }

    const imgflipData = await response.json()

    if (!imgflipData.success) {
      throw new Error("Imgflip API returned success: false")
    }

    // Transform Imgflip data to our format
    const templates = imgflipData.data.memes.map((meme: any) => ({
      id: meme.id,
      imgflip_id: meme.id, // Keep original ID for caption API
      name: meme.name,
      url: meme.url,
      width: meme.width,
      height: meme.height,
      box_count: meme.box_count,
    }))

    // Update cache
    templateCache = templates
    cacheTimestamp = now

    console.log(`✅ Fetched and cached ${templates.length} templates from Imgflip`)

    return NextResponse.json({
      success: true,
      data: templates,
      source: "imgflip",
      cached: false,
    })
  } catch (error) {
    console.error("❌ Error fetching templates:", error)
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : "Unknown error fetching templates",
      },
      { status: 500 }
    )
  }
}
