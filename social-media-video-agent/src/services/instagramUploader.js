import { IgApiClient } from 'instagram-private-api';
import fs from 'fs';
import { config } from '../config/config.js';

export class InstagramUploader {
  constructor() {
    this.ig = new IgApiClient();
    this.ig.state.generateDevice(config.instagram.username);
  }

  /**
   * Login to Instagram
   */
  async login() {
    console.log('Logging in to Instagram...');

    try {
      await this.ig.account.login(
        config.instagram.username,
        config.instagram.password
      );
      console.log('Instagram login successful!');
      return { success: true };
    } catch (error) {
      console.error('Instagram login error:', error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Upload video to Instagram (Feed post)
   */
  async uploadVideo(videoPath, metadata) {
    console.log('Uploading video to Instagram...');

    try {
      // Login first
      await this.login();

      const videoBuffer = fs.readFileSync(videoPath);
      const coverImagePath = metadata.thumbnail || videoPath;
      const coverImage = fs.readFileSync(coverImagePath);

      const response = await this.ig.publish.video({
        video: videoBuffer,
        coverImage: coverImage,
        caption: this.formatCaption(metadata),
      });

      console.log('Instagram upload successful!');
      console.log('Post ID:', response.media.id);

      return {
        platform: 'instagram',
        success: true,
        postId: response.media.id,
        url: `https://www.instagram.com/p/${response.media.code}/`,
        data: response,
      };
    } catch (error) {
      console.error('Instagram upload error:', error.message);
      return {
        platform: 'instagram',
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Upload video to Instagram Reels
   */
  async uploadReel(videoPath, metadata) {
    console.log('Uploading reel to Instagram...');

    try {
      await this.login();

      const videoBuffer = fs.readFileSync(videoPath);
      const coverImagePath = metadata.thumbnail || videoPath;
      const coverImage = fs.readFileSync(coverImagePath);

      const response = await this.ig.publish.video({
        video: videoBuffer,
        coverImage: coverImage,
        caption: this.formatCaption(metadata),
        shareToFeed: true, // Share to feed as well
      });

      console.log('Instagram Reel upload successful!');

      return {
        platform: 'instagram_reels',
        success: true,
        postId: response.media.id,
        url: `https://www.instagram.com/reel/${response.media.code}/`,
        data: response,
      };
    } catch (error) {
      console.error('Instagram Reel upload error:', error.message);
      return {
        platform: 'instagram_reels',
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Upload story to Instagram
   */
  async uploadStory(videoPath, metadata) {
    console.log('Uploading story to Instagram...');

    try {
      await this.login();

      const videoBuffer = fs.readFileSync(videoPath);

      const response = await this.ig.publish.story({
        video: videoBuffer,
      });

      console.log('Instagram Story upload successful!');

      return {
        platform: 'instagram_story',
        success: true,
        storyId: response.media.id,
        data: response,
      };
    } catch (error) {
      console.error('Instagram Story upload error:', error.message);
      return {
        platform: 'instagram_story',
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Format caption with hashtags
   */
  formatCaption(metadata) {
    const caption = metadata.description || '';
    const hashtags = metadata.tags
      ? '\n\n' + metadata.tags.map(tag => `#${tag.replace(/\s+/g, '')}`).join(' ')
      : '';

    return caption + hashtags;
  }

  /**
   * Get user info
   */
  async getUserInfo() {
    try {
      await this.login();
      const user = await this.ig.user.info(this.ig.state.cookieUserId);
      return user;
    } catch (error) {
      console.error('Error getting user info:', error.message);
      return null;
    }
  }
}
