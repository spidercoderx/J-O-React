import { google } from 'googleapis';
import fs from 'fs';
import { config } from '../config/config.js';

export class YouTubeUploader {
  constructor() {
    this.oauth2Client = new google.auth.OAuth2(
      config.youtube.clientId,
      config.youtube.clientSecret,
      config.youtube.redirectUri
    );

    if (config.youtube.refreshToken) {
      this.oauth2Client.setCredentials({
        refresh_token: config.youtube.refreshToken,
      });
    }

    this.youtube = google.youtube({
      version: 'v3',
      auth: this.oauth2Client,
    });
  }

  /**
   * Generate OAuth2 URL for user authorization
   */
  getAuthUrl() {
    const scopes = [
      'https://www.googleapis.com/auth/youtube.upload',
      'https://www.googleapis.com/auth/youtube',
    ];

    return this.oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
    });
  }

  /**
   * Exchange authorization code for tokens
   */
  async getTokens(code) {
    const { tokens } = await this.oauth2Client.getToken(code);
    this.oauth2Client.setCredentials(tokens);
    return tokens;
  }

  /**
   * Upload video to YouTube
   */
  async uploadVideo(videoPath, metadata) {
    console.log('Uploading video to YouTube...');

    try {
      const fileSize = fs.statSync(videoPath).size;

      const response = await this.youtube.videos.insert({
        part: ['snippet', 'status'],
        requestBody: {
          snippet: {
            title: metadata.title || 'Untitled Video',
            description: metadata.description || '',
            tags: metadata.tags || [],
            categoryId: '22', // People & Blogs
            defaultLanguage: 'en',
          },
          status: {
            privacyStatus: metadata.privacyStatus || 'public',
            selfDeclaredMadeForKids: false,
          },
        },
        media: {
          body: fs.createReadStream(videoPath),
        },
      }, {
        onUploadProgress: (evt) => {
          const progress = (evt.bytesRead / fileSize) * 100;
          console.log(`YouTube upload progress: ${progress.toFixed(2)}%`);
        },
      });

      const videoId = response.data.id;
      const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;

      console.log('YouTube upload successful!');
      console.log('Video URL:', videoUrl);

      return {
        platform: 'youtube',
        success: true,
        videoId,
        url: videoUrl,
        data: response.data,
      };
    } catch (error) {
      console.error('YouTube upload error:', error.message);
      return {
        platform: 'youtube',
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * Update video thumbnail
   */
  async updateThumbnail(videoId, thumbnailPath) {
    console.log('Updating YouTube thumbnail...');

    try {
      await this.youtube.thumbnails.set({
        videoId,
        media: {
          body: fs.createReadStream(thumbnailPath),
        },
      });

      console.log('Thumbnail updated successfully!');
      return { success: true };
    } catch (error) {
      console.error('Thumbnail update error:', error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Add video to playlist
   */
  async addToPlaylist(videoId, playlistId) {
    console.log('Adding video to playlist...');

    try {
      await this.youtube.playlistItems.insert({
        part: ['snippet'],
        requestBody: {
          snippet: {
            playlistId,
            resourceId: {
              kind: 'youtube#video',
              videoId,
            },
          },
        },
      });

      console.log('Video added to playlist successfully!');
      return { success: true };
    } catch (error) {
      console.error('Playlist addition error:', error.message);
      return { success: false, error: error.message };
    }
  }
}
