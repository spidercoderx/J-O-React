import axios from 'axios';
import fs from 'fs';
import FormData from 'form-data';
import { config } from '../config/config.js';

export class TikTokUploader {
  constructor() {
    this.accessToken = config.tiktok.accessToken;
    this.openId = config.tiktok.openId;
    this.baseUrl = 'https://open.tiktokapis.com/v2';
  }

  /**
   * Initialize video upload
   */
  async initializeUpload(metadata) {
    console.log('Initializing TikTok upload...');

    try {
      const response = await axios.post(
        `${this.baseUrl}/post/publish/video/init/`,
        {
          post_info: {
            title: metadata.title || 'Untitled Video',
            privacy_level: metadata.privacyLevel || 'PUBLIC_TO_EVERYONE',
            disable_duet: false,
            disable_comment: false,
            disable_stitch: false,
            video_cover_timestamp_ms: 1000,
          },
          source_info: {
            source: 'FILE_UPLOAD',
            video_size: fs.statSync(metadata.videoPath).size,
            chunk_size: 10000000, // 10MB chunks
            total_chunk_count: 1,
          },
        },
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      return response.data.data;
    } catch (error) {
      console.error('TikTok initialization error:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * Upload video to TikTok
   */
  async uploadVideo(videoPath, metadata) {
    console.log('Uploading video to TikTok...');

    try {
      // Step 1: Initialize upload
      const initData = await this.initializeUpload({ ...metadata, videoPath });
      const { publish_id, upload_url } = initData;

      // Step 2: Upload video file
      const videoBuffer = fs.readFileSync(videoPath);

      await axios.put(upload_url, videoBuffer, {
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': videoBuffer.length,
        },
        onUploadProgress: (progressEvent) => {
          const progress = (progressEvent.loaded / progressEvent.total) * 100;
          console.log(`TikTok upload progress: ${progress.toFixed(2)}%`);
        },
      });

      // Step 3: Publish the video
      const publishResponse = await axios.post(
        `${this.baseUrl}/post/publish/status/fetch/`,
        {
          publish_id,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      console.log('TikTok upload successful!');

      return {
        platform: 'tiktok',
        success: true,
        publishId: publish_id,
        status: publishResponse.data.data.status,
        data: publishResponse.data,
      };
    } catch (error) {
      console.error('TikTok upload error:', error.response?.data || error.message);
      return {
        platform: 'tiktok',
        success: false,
        error: error.response?.data || error.message,
      };
    }
  }

  /**
   * Check upload status
   */
  async checkUploadStatus(publishId) {
    console.log('Checking TikTok upload status...');

    try {
      const response = await axios.post(
        `${this.baseUrl}/post/publish/status/fetch/`,
        {
          publish_id: publishId,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      return response.data.data;
    } catch (error) {
      console.error('Status check error:', error.response?.data || error.message);
      return null;
    }
  }

  /**
   * Get creator info
   */
  async getCreatorInfo() {
    console.log('Getting TikTok creator info...');

    try {
      const response = await axios.get(
        `${this.baseUrl}/user/info/`,
        {
          params: {
            fields: 'open_id,union_id,avatar_url,display_name',
          },
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
          },
        }
      );

      return response.data.data;
    } catch (error) {
      console.error('Error getting creator info:', error.response?.data || error.message);
      return null;
    }
  }

  /**
   * Direct upload method (simpler alternative)
   */
  async directUpload(videoPath, metadata) {
    console.log('Using TikTok direct upload method...');

    try {
      const formData = new FormData();
      formData.append('video', fs.createReadStream(videoPath));
      formData.append('title', metadata.title || 'Untitled Video');

      if (metadata.description) {
        formData.append('description', metadata.description);
      }

      const response = await axios.post(
        `${this.baseUrl}/post/publish/content/init/`,
        formData,
        {
          headers: {
            ...formData.getHeaders(),
            'Authorization': `Bearer ${this.accessToken}`,
          },
        }
      );

      console.log('TikTok direct upload successful!');

      return {
        platform: 'tiktok',
        success: true,
        data: response.data,
      };
    } catch (error) {
      console.error('TikTok direct upload error:', error.response?.data || error.message);
      return {
        platform: 'tiktok',
        success: false,
        error: error.response?.data || error.message,
      };
    }
  }
}
