import { TwitterApi } from 'twitter-api-v2';
import fs from 'fs';
import { config } from '../config/config.js';

export class TwitterUploader {
  constructor() {
    this.client = new TwitterApi({
      appKey: config.twitter.apiKey,
      appSecret: config.twitter.apiSecret,
      accessToken: config.twitter.accessToken,
      accessSecret: config.twitter.accessSecret,
    });

    this.rwClient = this.client.readWrite;
  }

  /**
   * Upload video to Twitter/X
   */
  async uploadVideo(videoPath, metadata) {
    console.log('Uploading video to Twitter/X...');

    try {
      // Step 1: Upload media
      const mediaId = await this.uploadMedia(videoPath);

      // Step 2: Wait for processing (required for videos)
      await this.waitForProcessing(mediaId);

      // Step 3: Create tweet with video
      const tweet = await this.rwClient.v2.tweet({
        text: this.formatTweet(metadata),
        media: {
          media_ids: [mediaId],
        },
      });

      const tweetUrl = `https://twitter.com/user/status/${tweet.data.id}`;

      console.log('Twitter upload successful!');
      console.log('Tweet URL:', tweetUrl);

      return {
        platform: 'twitter',
        success: true,
        tweetId: tweet.data.id,
        url: tweetUrl,
        data: tweet.data,
      };
    } catch (error) {
      console.error('Twitter upload error:', error.message);
      return {
        platform: 'twitter',
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Upload media file
   */
  async uploadMedia(videoPath) {
    console.log('Uploading media to Twitter...');

    const videoBuffer = fs.readFileSync(videoPath);
    const mediaId = await this.rwClient.v1.uploadMedia(videoBuffer, {
      mimeType: 'video/mp4',
    });

    console.log('Media uploaded, ID:', mediaId);
    return mediaId;
  }

  /**
   * Wait for video processing to complete
   */
  async waitForProcessing(mediaId, maxAttempts = 30) {
    console.log('Waiting for video processing...');

    for (let i = 0; i < maxAttempts; i++) {
      const status = await this.rwClient.v1.mediaInfo(mediaId);

      if (status.processing_info?.state === 'succeeded') {
        console.log('Video processing completed!');
        return true;
      }

      if (status.processing_info?.state === 'failed') {
        throw new Error('Video processing failed');
      }

      const waitTime = status.processing_info?.check_after_secs || 5;
      console.log(`Processing... waiting ${waitTime} seconds`);
      await new Promise(resolve => setTimeout(resolve, waitTime * 1000));
    }

    throw new Error('Video processing timeout');
  }

  /**
   * Format tweet text
   */
  formatTweet(metadata) {
    let text = metadata.description || metadata.title || '';

    // Twitter allows 280 characters
    if (text.length > 250) {
      text = text.substring(0, 247) + '...';
    }

    // Add hashtags
    if (metadata.tags && metadata.tags.length > 0) {
      const hashtags = metadata.tags
        .slice(0, 3)
        .map(tag => `#${tag.replace(/\s+/g, '')}`)
        .join(' ');

      const textWithHashtags = `${text}\n\n${hashtags}`;

      if (textWithHashtags.length <= 280) {
        text = textWithHashtags;
      }
    }

    return text;
  }

  /**
   * Upload video as thread
   */
  async uploadAsThread(videoPath, metadata) {
    console.log('Creating Twitter thread with video...');

    try {
      // Upload video in first tweet
      const firstTweet = await this.uploadVideo(videoPath, {
        ...metadata,
        description: metadata.hook || metadata.title,
      });

      if (!firstTweet.success) {
        return firstTweet;
      }

      // Add reply tweets with additional info
      if (metadata.script && metadata.script.scenes) {
        const replyText = metadata.script.scenes
          .map(s => s.narration)
          .join('\n\n');

        await this.rwClient.v2.reply(replyText, firstTweet.tweetId);
      }

      return firstTweet;
    } catch (error) {
      console.error('Thread creation error:', error.message);
      return {
        platform: 'twitter',
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Get authenticated user info
   */
  async getUserInfo() {
    try {
      const user = await this.rwClient.v2.me();
      return user.data;
    } catch (error) {
      console.error('Error getting user info:', error.message);
      return null;
    }
  }

  /**
   * Post text-only tweet
   */
  async postTweet(text) {
    try {
      const tweet = await this.rwClient.v2.tweet({ text });
      return {
        success: true,
        tweetId: tweet.data.id,
        url: `https://twitter.com/user/status/${tweet.data.id}`,
      };
    } catch (error) {
      console.error('Tweet posting error:', error.message);
      return {
        success: false,
        error: error.message,
      };
    }
  }
}
