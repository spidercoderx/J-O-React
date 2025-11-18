import Replicate from 'replicate';
import OpenAI from 'openai';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { config } from '../config/config.js';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class VideoGenerator {
  constructor() {
    this.openai = new OpenAI({ apiKey: config.openai.apiKey });
    this.replicate = new Replicate({ auth: config.replicate.apiToken });
  }

  /**
   * Generate video script based on trending topic
   */
  async generateScript(topic) {
    console.log(`Generating script for topic: ${topic}`);

    const prompt = `Create an engaging 30-second video script about: ${topic}

    The script should be:
    - Attention-grabbing with a hook in the first 3 seconds
    - Concise and easy to understand
    - Include visual descriptions for each scene
    - Optimized for social media engagement

    Format the response as JSON with this structure:
    {
      "hook": "Opening line/hook",
      "scenes": [
        {"duration": 5, "narration": "text", "visual": "description"},
        ...
      ],
      "cta": "Call to action"
    }`;

    const completion = await this.openai.chat.completions.create({
      model: "gpt-4-turbo-preview",
      messages: [
        { role: "system", content: "You are a viral social media video script writer." },
        { role: "user", content: prompt }
      ],
      response_format: { type: "json_object" }
    });

    return JSON.parse(completion.choices[0].message.content);
  }

  /**
   * Generate video visuals using AI
   */
  async generateVideoWithAI(script, outputPath) {
    console.log('Generating video with AI...');

    try {
      // Generate video using Replicate's AnimateDiff or similar model
      const output = await this.replicate.run(
        "lucataco/animate-diff:beecf59c4aee8d81bf04f0381033dfa10dc16e845b4ae00d281e2fa377e48a9f",
        {
          input: {
            prompt: script.scenes.map(s => s.visual).join('. '),
            num_frames: 24,
            num_inference_steps: 25,
            guidance_scale: 7.5,
            motion_module: "mm_sd_v15_v2",
          }
        }
      );

      // Download the generated video
      const videoUrl = Array.isArray(output) ? output[0] : output;
      const response = await axios.get(videoUrl, { responseType: 'stream' });

      const writer = fs.createWriteStream(outputPath);
      response.data.pipe(writer);

      return new Promise((resolve, reject) => {
        writer.on('finish', () => resolve(outputPath));
        writer.on('error', reject);
      });
    } catch (error) {
      console.error('Error generating video with AI:', error);
      throw error;
    }
  }

  /**
   * Generate simple video from images (fallback method)
   */
  async generateVideoFromImages(script, outputPath) {
    console.log('Generating video from images...');

    // Generate images for each scene using DALL-E
    const imagePromises = script.scenes.map(async (scene, index) => {
      const response = await this.openai.images.generate({
        model: "dall-e-3",
        prompt: scene.visual,
        n: 1,
        size: "1792x1024",
        quality: "hd",
      });

      const imageUrl = response.data[0].url;
      const imagePath = path.join(__dirname, '../../videos', `scene_${index}.png`);

      // Download image
      const imageResponse = await axios.get(imageUrl, { responseType: 'stream' });
      const writer = fs.createWriteStream(imagePath);
      imageResponse.data.pipe(writer);

      return new Promise((resolve, reject) => {
        writer.on('finish', () => resolve(imagePath));
        writer.on('error', reject);
      });
    });

    const imagePaths = await Promise.all(imagePromises);

    // TODO: Use ffmpeg to combine images into video with transitions
    // This would require fluent-ffmpeg setup
    console.log('Generated images:', imagePaths);

    return outputPath;
  }

  /**
   * Generate text-to-speech narration
   */
  async generateNarration(script, outputPath) {
    console.log('Generating narration...');

    const fullText = [
      script.hook,
      ...script.scenes.map(s => s.narration),
      script.cta
    ].join(' ');

    const mp3Response = await this.openai.audio.speech.create({
      model: "tts-1-hd",
      voice: "alloy",
      input: fullText,
    });

    const buffer = Buffer.from(await mp3Response.arrayBuffer());
    fs.writeFileSync(outputPath, buffer);

    return outputPath;
  }

  /**
   * Main method to generate complete video
   */
  async generateVideo(topic) {
    console.log(`Starting video generation for topic: ${topic}`);

    // Create videos directory if it doesn't exist
    const videosDir = path.join(__dirname, '../../videos');
    if (!fs.existsSync(videosDir)) {
      fs.mkdirSync(videosDir, { recursive: true });
    }

    const timestamp = Date.now();
    const videoPath = path.join(videosDir, `video_${timestamp}.mp4`);
    const audioPath = path.join(videosDir, `audio_${timestamp}.mp3`);
    const metadataPath = path.join(videosDir, `metadata_${timestamp}.json`);

    try {
      // 1. Generate script
      const script = await this.generateScript(topic);
      console.log('Script generated:', script);

      // 2. Generate narration
      await this.generateNarration(script, audioPath);
      console.log('Narration generated:', audioPath);

      // 3. Generate video (try AI first, fallback to images)
      try {
        await this.generateVideoWithAI(script, videoPath);
      } catch (error) {
        console.log('AI video generation failed, using image method...');
        await this.generateVideoFromImages(script, videoPath);
      }

      // 4. Save metadata
      const metadata = {
        topic,
        script,
        timestamp,
        videoPath,
        audioPath,
        title: `${topic} - Trending Now!`,
        description: `${script.hook}\n\n${script.cta}`,
        tags: topic.split(' ').slice(0, 5),
      };

      fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));

      console.log('Video generation complete!');
      return metadata;
    } catch (error) {
      console.error('Error generating video:', error);
      throw error;
    }
  }

  /**
   * Generate captions/subtitles
   */
  async generateCaptions(script) {
    const captions = [];
    let startTime = 0;

    for (const scene of script.scenes) {
      captions.push({
        start: startTime,
        end: startTime + scene.duration,
        text: scene.narration,
      });
      startTime += scene.duration;
    }

    return captions;
  }
}
