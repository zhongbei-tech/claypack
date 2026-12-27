import { AudioClip, AudioSource, Node, resources } from 'cc';
import { MaterialSfx } from './types';

const SFX_KEYS = [
    'sfx_pickup',
    'sfx_rotate',
    'sfx_hover',
    'press_clay',
    'press_fabric',
    'sfx_snap_glass',
    'sfx_snap_wood',
    'sfx_combo',
    'sfx_reject',
    'sfx_win',
] as const;

type SfxKey = (typeof SFX_KEYS)[number];

/**
 * Cross-platform tactile SFX service.
 * Uses native Cocos AudioSource + preloaded MP3 and WAV clips (works on Android, iOS, WeChat, Web)
 * with WebAudio oscillator fallback on browsers before clips finish loading.
 */
export class AudioService {
    private static ctx: AudioContext | null = null;
    private static sfxSource: AudioSource | null = null;
    private static clips: Partial<Record<SfxKey, AudioClip>> = {};
    private static initialized = false;
    private static lastHoverTime = 0;
    public static muted = false;

    public static init(hostNode: Node): void {
        if (!this.sfxSource || !this.sfxSource.isValid) {
            const sfxNode = new Node('SfxAudioHost');
            sfxNode.parent = hostNode;
            this.sfxSource = sfxNode.addComponent(AudioSource);
            this.sfxSource.loop = false;
            this.sfxSource.playOnAwake = false;
            this.sfxSource.volume = 1.0;
        }
        if (this.initialized) return;
        this.initialized = true;
        for (const key of SFX_KEYS) {
            resources.load(`audio/${key}`, AudioClip, (err, clip) => {
                if (!err && clip) {
                    this.clips[key] = clip;
                }
            });
        }
    }

    private static playClip(key: SfxKey, volume = 0.85): boolean {
        if (this.muted) return true;
        const clip = this.clips[key];
        if (clip && this.sfxSource && this.sfxSource.isValid) {
            this.sfxSource.playOneShot(clip, volume);
            return true;
        }
        return false;
    }

    private static getCtx(): AudioContext | null {
        if (this.muted || typeof window === 'undefined') return null;
        const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!AC) return null;
        if (!this.ctx) this.ctx = new AC();
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
    }

    public static playPickup(): void {
        if (this.playClip('sfx_pickup', 0.36)) return;
        this.tone(360, 520, 0.06, 'sine', 0.14);
    }

    public static playRotate(): void {
        if (this.playClip('sfx_rotate', 0.43)) return;
        this.tone(540, 680, 0.05, 'triangle', 0.12);
    }

    public static playHoverSnap(): boolean {
        const now = Date.now();
        if (now - this.lastHoverTime < 245) return false;
        this.lastHoverTime = now;
        if (!this.playClip('sfx_hover', 0.12)) this.tone(620, 740, 0.04, 'sine', 0.04);
        return true;
    }

    public static playSnap(material: MaterialSfx, combo = 0): void {
        const key: SfxKey =
            material === 'glass' ? 'sfx_snap_glass' :
            material === 'wood' ? 'sfx_snap_wood' :
            material === 'fabric' ? 'press_fabric' : 'press_clay';
        if (this.playClip(key, material === 'glass' ? 0.42 : material === 'wood' ? 0.52 : 0.89)) {
            if (combo > 0 && combo % 3 === 0) {
                this.playClip('sfx_combo', 0.21);
            }
            return;
        }

        const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
        const chimeFreq = scale[Math.min(combo, scale.length - 1)];
        if (material === 'glass') {
            this.tone(1080 + combo * 60, 1340 + combo * 60, 0.08, 'sine', 0.12);
        } else if (material === 'wood') {
            this.tone(260, 180, 0.07, 'triangle', 0.15);
        } else if (material === 'fabric') {
            this.tone(210, 155, 0.08, 'sine', 0.13);
        } else {
            this.tone(380, 560, 0.06, 'sine', 0.13);
        }
        if (combo > 0 && combo % 3 === 0) {
            this.tone(chimeFreq, chimeFreq * 1.015, 0.14, 'triangle', 0.13);
        }
    }

    public static playReject(): void {
        if (this.playClip('sfx_reject', 0.72)) return;
        this.tone(190, 130, 0.09, 'sine', 0.14);
    }

    public static playWin(): void {
        if (this.playClip('sfx_win', 0.7)) return;
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, i) => {
            setTimeout(() => this.tone(freq, freq * 1.02, 0.18, 'triangle', 0.14), i * 85);
        });
    }

    private static tone(startFreq: number, endFreq: number, dur: number, type: OscillatorType, gainVal: number): void {
        const ctx = this.getCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(startFreq, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
        gain.gain.setValueAtTime(gainVal, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.01);
    }
}
