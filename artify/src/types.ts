export interface ImageSettings {
  opacity: number;       // 0 to 1
  scale: number;         // 0.2 to 5
  rotation: number;      // 0 to 360
  translateX: number;
  translateY: number;
  isFlippedH: boolean;
  isFlippedV: boolean;
  filter: 'none' | 'grayscale' | 'invert' | 'high-contrast' | 'outline';
}

export type RecordingMode = 'camera' | 'composite';

export interface SampleImage {
  id: string;
  name: string;
  category: string;
  url: string;
  artist?: string;
}
