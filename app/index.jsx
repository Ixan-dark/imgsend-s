import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image, TextInput, Alert, ScrollView, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as SMS from 'expo-sms';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SmsAndroid from 'react-native-sms-android';
import { compressImageExpo } from "../utils/imageCompressorExpo"
import { chunkEncodedData } from '../utils/smsChunker';
import { crc32 } from '../utils/crc32';

export default function App() {
  const [imageUri, setImageUri] = useState(null);
  const [base64String, setBase64String] = useState(null);
  const [recipient, setRecipient] = useState('');
  const [chunks, setChunks] = useState([]);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [isSending, setIsSending] = useState(false);

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission denied', 'Please allow photo access');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      base64: false,
      quality: 0.7,
    });
    if (!res.canceled) {
      setImageUri(res.assets[0].uri);
      // compress and get base64
      const compressed = await compressImageExpo(res.assets[0].uri, 0.7);
      if (compressed && compressed.base64) {
        setBase64String(compressed.base64);
      }
    }
  };

  const prepareChunks = async () => {
    if (!base64String) {
      Alert.alert('No image', 'Pick an image first');
      return;
    }
    // Generate messageId (timestamp)
    const messageId = Date.now().toString(36);
    // Compute CRC32 of the base64 string to verify later
    const crc = crc32(base64String).toString(16);
    // Chunk the data with messageId
    const parts = chunkEncodedData(base64String, messageId, crc);
    setChunks({ parts, messageId, crc });
    setProgress({ current: 0, total: parts.length });
    return { parts, messageId, crc };
  };

  async function sendChunksAutomatically(parts, recipientNumber) {
    setIsSending(true);

    try {
      for (let i = 0; i < parts.length; i++) {
        await SmsAndroid.autoSend(
          recipientNumber,
          parts[i],
          (fail) => {
            console.log('Failed:', fail);
            throw new Error(`Failed to send chunk ${i + 1}: ${fail}`);
          },
          (success) => {
            console.log('Success:', success);
          }
        );
        
        setProgress({ current: i + 1, total: parts.length });
        
        // Wait between messages to avoid carrier rate limiting
        if (i < parts.length - 1) {
          await new Promise(r => setTimeout(r, 1500));
        }
      }

      Alert.alert('Success', `Successfully sent ${parts.length} messages automatically!`);
    } catch (err) {
      Alert.alert('Send Error', err.message);
      throw err;
    } finally {
      setIsSending(false);
    }
  }

  async function sendChunksManually(parts, recipientNumber) {
    setIsSending(true);

    try {
      for (let i = 0; i < parts.length; i++) {
        const body = parts[i];
        const isAvailable = await SMS.isAvailableAsync();
        if (!isAvailable) {
          Alert.alert('SMS not available', 'Your device cannot send SMS');
          return;
        }
        // Open SMS composer for user to manually send
        await SMS.sendSMSAsync([recipientNumber], body);
        setProgress({ current: i + 1, total: parts.length });
        
        // Wait a bit before opening next composer
        if (i < parts.length - 1) {
          await new Promise(r => setTimeout(r, 700));
        }
      }
      Alert.alert('Done', `Opened SMS composer for ${parts.length} messages. Please confirm each send.`);
    } catch (err) {
      Alert.alert('Send Error', err.message);
      throw err;
    } finally {
      setIsSending(false);
    }
  }

  const send = async () => {
    if (!imageUri || !recipient) {
      Alert.alert('Incomplete', 'Pick an image and enter recipient number');
      return;
    }
    try {
      const { parts, messageId, crc } = await prepareChunks();
      
      // Use automatic sending on Android, manual on iOS
      if (Platform.OS === 'android') {
        await sendChunksAutomatically(parts, recipient);
      } else {
        await sendChunksManually(parts, recipient);
      }
      
      // Save last sent metadata
      await AsyncStorage.setItem('lastSent', JSON.stringify({ 
        messageId, 
        crc, 
        partsCount: parts.length, 
        recipient,
        timestamp: Date.now()
      }));
      // Clear form
      setImageUri(null);
      setBase64String(null);
      setChunks([]);
      setProgress({ current: 0, total: 0 });
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  return (
    <ScrollView style={{ padding: 16 }}>
      <Text style={{ fontSize: 22, fontWeight: 'bold' }}>SMS Image Sender</Text>
      
      {Platform.OS === 'android' && (
        <View style={{ marginTop: 8, padding: 8, backgroundColor: '#D1FAE5', borderRadius: 6 }}>
          <Text style={{ fontSize: 12, color: '#065F46' }}>
            ✓ Automatic sending enabled (Android)
          </Text>
        </View>
      )}
      
      {Platform.OS === 'ios' && (
        <View style={{ marginTop: 8, padding: 8, backgroundColor: '#FEF3C7', borderRadius: 6 }}>
          <Text style={{ fontSize: 12, color: '#92400E' }}>
            ⓘ Manual sending mode (iOS)
          </Text>
        </View>
      )}

      <TouchableOpacity 
        onPress={pickImage} 
        style={{ marginTop: 12, backgroundColor: '#eee', padding: 10 }}
        disabled={isSending}
      >
        {imageUri ? 
          <Image source={{ uri: imageUri }} style={{ width: '100%', height: 250, resizeMode: 'contain' }} /> :
          <Text>Tap to pick image</Text>
        }
      </TouchableOpacity>

      <TextInput
        placeholder="+233xxxxxxxxx"
        value={recipient}
        onChangeText={setRecipient}
        keyboardType="phone-pad"
        editable={!isSending}
        style={{ 
          marginTop: 12, 
          borderWidth: 1, 
          padding: 8, 
          borderRadius: 8,
          backgroundColor: isSending ? '#f5f5f5' : 'white'
        }}
      />

      <TouchableOpacity 
        onPress={send} 
        disabled={isSending}
        style={{ 
          marginTop: 12, 
          backgroundColor: isSending ? '#9CA3AF' : '#4F46E5', 
          padding: 12, 
          borderRadius: 8 
        }}
      >
        <Text style={{ color: 'white', textAlign: 'center', fontWeight: 'bold' }}>
          {isSending ? 'Sending...' : 
            Platform.OS === 'android' ? 'Send Automatically' : 'Send via SMS Composer'}
        </Text>
      </TouchableOpacity>

      {progress.total > 0 && (
        <View style={{ marginTop: 12 }}>
          <Text style={{ fontSize: 16, fontWeight: '600' }}>
            Progress: {progress.current} / {progress.total}
          </Text>
          <View style={{ 
            height: 8, 
            backgroundColor: '#E5E7EB', 
            borderRadius: 4, 
            marginTop: 8,
            overflow: 'hidden'
          }}>
            <View style={{ 
              height: '100%', 
              backgroundColor: '#4F46E5',
              width: `${(progress.current / progress.total) * 100}%`
            }} />
          </View>
        </View>
      )}

      <View style={{ marginTop: 20, padding: 12, backgroundColor: '#F3F4F6', borderRadius: 8 }}>
        <Text style={{ fontWeight: '600', marginBottom: 8 }}>📱 Platform Info</Text>
        {Platform.OS === 'android' ? (
          <Text style={{ fontSize: 12 }}>
            • Messages sent automatically in background{'\n'}
            • No user interaction required{'\n'}
            • 1.5 second delay between messages{'\n'}
            • Requires SMS permission
          </Text>
        ) : (
          <Text style={{ fontSize: 12 }}>
            • SMS composer opens for each message{'\n'}
            • You must tap "Send" for each chunk{'\n'}
            • iOS doesn't allow automatic SMS sending{'\n'}
            • Safer for user privacy
          </Text>
        )}
      </View>
    </ScrollView>
  );
}