import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * POST /api/generate-meme/image
 * Accepts either:
 *   - JSON: { imageBase64: "data:image/jpeg;base64,..." }
 *   - multipart/form-data: { image: File }
 */
export async function POST(request: NextRequest) {
  try {
    let base64Image: string | null = null;
    const contentType = request.headers.get("content-type") || "";

    //
    // 1. JSON (Frontend compressed base64)
    //
    if (contentType.includes("application/json")) {
      const body = await request.json();
      base64Image = body.imageBase64;

      if (!base64Image) {
        return NextResponse.json(
          { error: "imageBase64 is required" },
          { status: 400 }
        );
      }
    }

    //
    // 2. multipart/form-data (fallback for file uploads)
    //
    else if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const blob = formData.get("image");

      if (!(blob instanceof Blob)) {
        return NextResponse.json(
          { error: "Invalid or missing file upload" },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await blob.arrayBuffer());
      const mime = blob.type || "image/jpeg";
      base64Image = `data:${mime};base64,${buffer.toString("base64")}`;
    }

    //
    // 3. Unsupported content type
    //
    else {
      return NextResponse.json(
        { error: "Unsupported content type" },
        { status: 415 }
      );
    }

    //
    // 🔥 Run Vision Agent (now accepts a base64 string)
    //
    const analysis = await analyzeImageWithVision(base64Image);

    //
    // Meme creation pipeline
    //
    const memePrompt = analysis.description;
    const template = await selectMemeTemplate(memePrompt);
    const captions = await generateCaptions(memePrompt, template, analysis);
    const imageUrl = await renderMemeImage(base64Image, captions); // (TODO)

    //
    // Final response object
    //
    const meme = {
      topText: captions.topText,
      bottomText: captions.bottomText,
      template,
      imageUrl,
      analysis: analysis.description,
    };

    return NextResponse.json({ meme });
  } catch (error) {
    console.error("❌ Error in image-to-meme route:", error);
    return NextResponse.json(
      { error: "Failed to process meme generation" },
      { status: 500 }
    );
  }
}

/**
 * Vision Agent (GPT-4o Vision)
 * Accepts base64 string: data:image/jpeg;base64,...
 */
async function analyzeImageWithVision(
  base64Image: string
): Promise<{ description: string; emotions: string[]; objects: string[] }> {
  if (!process.env.OPENAI_API_KEY) {
    console.warn("⚠️ OPENAI_API_KEY missing - using fallback");
    return {
      description: "An image that could be turned into a meme",
      emotions: ["neutral"],
      objects: ["unknown"],
    };
  }

  try {
    // Extract mime + pure base64
    const mimeType =
      base64Image.split(";")[0].replace("data:", "") || "image/jpeg";
    const pureBase64 =
      base64Image.split("base64,")[1] || base64Image;

    //
    // Vision API Request
    //
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Analyze this image and return ONLY JSON with:
- description
- emotions[]
- objects[]`,
            },
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${pureBase64}`,
              },
            },
          ],
        },
      ],
      max_tokens: 300,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("Vision returned empty");

    const analysis = JSON.parse(content);

    return {
      description: analysis.description || "An interesting image",
      emotions: analysis.emotions || ["neutral"],
      objects: analysis.objects || ["unknown"],
    };
  } catch (err) {
    console.error("❌ Vision Agent error:", err);

    return {
      description: "An image that could be turned into a meme",
      emotions: ["neutral"],
      objects: ["unknown"],
    };
  }
}

/** Template Agent (placeholder) */
async function selectMemeTemplate(prompt: string): Promise<string> {
  return "Generic Meme";
}

/** Caption Agent */
async function generateCaptions(
  prompt: string,
  template: string,
  imageAnalysis?: { description: string; emotions: string[]; objects: string[] }
): Promise<{ topText: string; bottomText: string }> {
  if (!process.env.OPENAI_API_KEY) {
    return { topText: "THIS IMAGE", bottomText: "MADE ME LAUGH" };
  }

  try {
    const systemPrompt = `You create funny, punchy meme captions...`;

    const context = imageAnalysis
      ? `
Image:
- Description: ${imageAnalysis.description}
- Emotions: ${imageAnalysis.emotions.join(", ")}
- Objects: ${imageAnalysis.objects.join(", ")}
`
      : "";

    const requestPrompt = `
Caption this meme:
${prompt}
${context}
Template: ${template}
Return JSON: { "topText": "", "bottomText": "" }
`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: requestPrompt },
      ],
      // Lower temperature for more focused captions
      temperature: 0.3,
      max_tokens: 300,
      response_format: { type: "json_object" },
    });

    // Debug: log raw caption response
    console.log("✉️ Image caption raw response:", JSON.stringify(response, null, 2))

    const captions = JSON.parse(response.choices[0]?.message?.content || "{}");

    return {
      topText: (captions.topText || "THIS IMAGE").toUpperCase(),
      bottomText: (captions.bottomText || "MADE ME LAUGH").toUpperCase(),
    };
  } catch (err) {
    console.error("❌ Caption Agent error:", err);
    return { topText: "THIS IMAGE", bottomText: "MADE ME LAUGH" };
  }
}

import sharp from "sharp";
import fs from "fs";
import path from "path";

// Load and encode Impact font as base64 once
const impactFontPath = path.join(process.cwd(), "public", "Impact.ttf");
const impactFontBase64 = fs.readFileSync(impactFontPath).toString("base64");

async function renderMemeImage(
  originalBase64: string,
  captions: { topText: string; bottomText: string }
): Promise<string> {
  try {
    const cleanBase64 = originalBase64.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(cleanBase64, "base64");

    const image = sharp(buffer);
    const metadata = await image.metadata();
    const width = metadata.width || 800;
    const height = metadata.height || 800;

    const top = captions.topText.toUpperCase();
    const bottom = captions.bottomText.toUpperCase();

    const svg = `
      <svg width="${width}" height="${height}">
        <defs>
          <style type="text/css">
            @font-face {
              font-family: 'ImpactCustom';
              src: url("data:font/ttf;base64,${impactFontBase64}") format("truetype");
            }
          </style>
        </defs>

        <style>
          .memeText {
            font-family: 'ImpactCustom';
            fill: white;
            stroke: black;
            stroke-width: 6px;
            font-size: ${Math.floor(height * 0.08)}px;
            text-anchor: middle;
            dominant-baseline: middle;
          }
        </style>

        <text x="${width / 2}" y="${height * 0.12}" class="memeText">${top}</text>
        <text x="${width / 2}" y="${height * 0.92}" class="memeText">${bottom}</text>
      </svg>
    `;

    const finalBuffer = await image
      .composite([
        {
          input: Buffer.from(svg),
          top: 0,
          left: 0,
        },
      ])
      .jpeg({ quality: 90 })
      .toBuffer();

    return `data:image/jpeg;base64,${finalBuffer.toString("base64")}`;
  } catch (err) {
    console.error("Render agent error:", err);
    return "";
  }
}
