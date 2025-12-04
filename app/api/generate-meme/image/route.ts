import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import sharp from "sharp";
import fs from "fs";
import path from "path";

// OpenAI client
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Load Impact font as base64
let impactFontBase64 = "";
try {
  const impactFontPath = path.join(process.cwd(), "public", "Impact.ttf");
  if (fs.existsSync(impactFontPath)) {
    impactFontBase64 = fs.readFileSync(impactFontPath).toString("base64");
  }
} catch (e) {
  console.warn("⚠️ Could not load Impact.ttf:", e);
}

// ------------------- POST -------------------
export async function POST(request: NextRequest) {
  try {
    let base64Image: string | null = null;
    const contentType = request.headers.get("content-type") || "";

    // JSON
    if (contentType.includes("application/json")) {
      const body = await request.json();
      base64Image = body.imageBase64;
      if (!base64Image) return NextResponse.json({ error: "imageBase64 required" }, { status: 400 });
    }
    // Multipart
    else if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const blob = formData.get("image");
      if (!(blob instanceof Blob)) return NextResponse.json({ error: "Invalid file" }, { status: 400 });
      const buffer = Buffer.from(await blob.arrayBuffer());
      const mime = blob.type || "image/jpeg";
      base64Image = `data:${mime};base64,${buffer.toString("base64")}`;
    } else {
      return NextResponse.json({ error: "Unsupported content type" }, { status: 415 });
    }

    const analysis = await analyzeImageWithVision(base64Image);
    const template = await selectMemeTemplate(analysis.description);
    const captions = await generateCaptions(analysis.description, template, analysis);

    // THIS IS THE FIX: render text **on top of original image** buffer
    const imageUrl = await renderMemeImage(base64Image, captions);

    return NextResponse.json({ meme: { ...captions, template, imageUrl, analysis: analysis.description } });
  } catch (err) {
    console.error("❌ Meme route error:", err);
    return NextResponse.json({ error: "Failed to generate meme" }, { status: 500 });
  }
}

<<<<<<< HEAD
// ------------------- RENDER -------------------
async function renderMemeImage(originalBase64: string, captions: { topText: string; bottomText: string }) {
=======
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
>>>>>>> 355c715b16ce8ac31a65178f3960b2dc7565ad11
  try {
    const cleanBase64 = originalBase64.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(cleanBase64, "base64");

    const image = sharp(buffer);
    const metadata = await image.metadata();
    const width = metadata.width || 800;
    const height = metadata.height || 800;

    // Text sizing
    const fontSize = Math.max(18, Math.floor(height * 0.08));
    const strokeWidth = Math.max(4, Math.floor(fontSize * 0.12));

    // SVG overlay
    const svg = `
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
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
            font-family: ${impactFontBase64 ? "'ImpactCustom', Impact, Arial, sans-serif" : "Impact, Arial, sans-serif"};
            fill: white;
            stroke: black;
<<<<<<< HEAD
            stroke-width: ${strokeWidth}px;
            font-size: ${fontSize}px;
            font-weight: 700;
=======
            stroke-width: 6px;
            font-size: ${Math.floor(height * 0.08)}px;
>>>>>>> 355c715b16ce8ac31a65178f3960b2dc7565ad11
            text-anchor: middle;
            dominant-baseline: middle;
            paint-order: stroke;
          }
        </style>

        <text x="${width/2}" y="${Math.floor(height*0.12)}" class="memeText">${escapeXml(captions.topText)}</text>
        <text x="${width/2}" y="${Math.floor(height*0.88)}" class="memeText">${escapeXml(captions.bottomText)}</text>
      </svg>
    `;

    const finalBuffer = await image
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
      .toBuffer();

    return `data:image/jpeg;base64,${finalBuffer.toString("base64")}`;
  } catch (err) {
    console.error("❌ Render error:", err);
    return "";
  }
}

// Escape SVG text
function escapeXml(unsafe: string) {
  return unsafe.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&apos;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// ------------------- TEMPLATE & CAPTIONS -------------------
async function selectMemeTemplate(prompt: string) { return "Generic Meme"; }

async function generateCaptions(prompt: string, template: string, imageAnalysis?: { description: string; emotions: string[]; objects: string[] }) {
  if (!process.env.OPENAI_API_KEY) return { topText: "THIS IMAGE", bottomText: "MADE ME LAUGH" };

  try {
    const systemPrompt = `You create funny, punchy meme captions.`;
    const context = imageAnalysis ? `
Image:
- Description: ${imageAnalysis.description}
- Emotions: ${imageAnalysis.emotions.join(", ")}
- Objects: ${imageAnalysis.objects.join(", ")}
` : "";

    const requestPrompt = `
Caption this meme:
${prompt}
${context}
Template: ${template}
Return JSON exactly like: { "topText": "...", "bottomText": "..." }
`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: requestPrompt },
      ],
      temperature: 0.6,
      max_tokens: 200,
      response_format: { type: "json_object" },
    });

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

// ------------------- VISION -------------------
async function analyzeImageWithVision(base64Image: string) {
  if (!process.env.OPENAI_API_KEY) return { description: "An image that could be turned into a meme", emotions: ["neutral"], objects: ["unknown"] };

  try {
    const mimeType = base64Image.split(";")[0].replace("data:", "") || "image/jpeg";
    const pureBase64 = base64Image.split("base64,")[1] || base64Image;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Analyze this image and return ONLY JSON with: description, emotions[], objects[]" },
            { type: "image_url", image_url: { url: `data:${mimeType};base64,${pureBase64}` } },
          ],
        },
      ],
      max_tokens: 300,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0]?.message?.content;
    const analysis = content ? JSON.parse(content) : {};
    return { description: analysis.description || "An image", emotions: analysis.emotions || ["neutral"], objects: analysis.objects || ["unknown"] };
  } catch (err) {
    console.error("❌ Vision error:", err);
    return { description: "An image", emotions: ["neutral"], objects: ["unknown"] };
  }
}
