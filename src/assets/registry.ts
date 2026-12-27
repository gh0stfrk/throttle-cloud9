import { AnimatedSprite, Assets, Sprite, Texture } from 'pixi.js';
import {
  ANIMATED_ASSET_MANIFEST,
  ASSET_IDS,
  ASSET_MANIFEST,
  DETAILED_SPONSORS,
  svgToDataUrl,
  type AnimatedAssetId,
  type AssetDefinition,
  type AssetId,
} from './manifest';
import { resolvePublicPath } from './public-path';

export class GameAssets {
  private readonly textures: Record<AssetId, Texture>;
  private readonly bannerTextures: Map<string, Texture>;
  private readonly cacheKeys: string[];

  constructor(
    textures: Record<AssetId, Texture>,
    bannerTextures: Map<string, Texture>,
    cacheKeys: string[],
  ) {
    this.textures = textures;
    this.bannerTextures = bannerTextures;
    this.cacheKeys = cacheKeys;
  }

  getTexture(id: AssetId): Texture {
    return this.textures[id];
  }

  getBannerTexture(bannerId: string): Texture | null {
    return this.bannerTextures.get(bannerId) ?? null;
  }

  getDefinition(id: AssetId): AssetDefinition {
    return ASSET_MANIFEST[id];
  }

  /**
   * Creates a Sprite sized in simulation meters for placement inside the Y-flipped worldLayer.
   */
  createWorldSprite(id: AssetId): Sprite {
    const def = ASSET_MANIFEST[id];
    const texture = this.textures[id];
    const sprite = new Sprite(texture);
    sprite.anchor.set(def.anchor.x, def.anchor.y);
    const scaleX = def.worldSize.width / texture.width;
    const scaleY = def.worldSize.height / texture.height;
    // worldLayer uses negative Y scale so Planck +Y points up; negate sprite Y scale so art stays upright.
    sprite.scale.set(scaleX, -scaleY);
    return sprite;
  }

  /**
   * Creates a standard screen-space Sprite (Y-down, pixel units).
   */
  createScreenSprite(id: AssetId): Sprite {
    const def = ASSET_MANIFEST[id];
    const sprite = new Sprite(this.textures[id]);
    sprite.anchor.set(def.anchor.x, def.anchor.y);
    return sprite;
  }

  getAnimationFrames(id: AnimatedAssetId): Texture[] {
    const def = ANIMATED_ASSET_MANIFEST[id];
    return def.frames.map((frameId) => this.textures[frameId]);
  }

  /**
   * Creates a frame-animated AnimatedSprite sized in simulation meters for the Y-flipped worldLayer.
   * Uses autoUpdate: false so callers advance it deterministically from the main render loop.
   */
  createAnimatedWorldSprite(id: AnimatedAssetId): AnimatedSprite {
    const def = ANIMATED_ASSET_MANIFEST[id];
    const textures = this.getAnimationFrames(id);
    const sprite = new AnimatedSprite({
      textures,
      autoUpdate: false,
      autoPlay: true,
      animationSpeed: def.fps / 60,
    });
    sprite.anchor.set(def.anchor.x, def.anchor.y);
    const refTex = textures[0];
    const scaleX = def.worldSize.width / refTex.width;
    const scaleY = def.worldSize.height / refTex.height;
    sprite.scale.set(scaleX, -scaleY);
    return sprite;
  }

  async destroy(): Promise<void> {
    await Promise.all(this.cacheKeys.map((key) => Assets.unload(key)));
  }
}

export async function loadGameAssets(): Promise<GameAssets> {
  const textures = {} as Record<AssetId, Texture>;
  const bannerTextures = new Map<string, Texture>();
  const cacheKeys: string[] = [];

  await Promise.all([
    ...ASSET_IDS.map(async (id) => {
      const def = ASSET_MANIFEST[id];
      const src = svgToDataUrl(def.rawSvg);
      const texture = await Assets.load<Texture>({
        src,
        parser: 'svg',
        data: {
          resolution: def.resolution,
        },
      });
      textures[id] = texture;
      cacheKeys.push(src);
    }),
    ...DETAILED_SPONSORS.banners.map(async (banner) => {
      if (!banner.image) return;
      const url = resolvePublicPath(banner.image, import.meta.env.BASE_URL);
      try {
        const texture = await Assets.load<Texture>(url);
        bannerTextures.set(banner.id, texture);
        cacheKeys.push(url);
      } catch {
        // If a custom sponsor banner image is missing or unreadable, fall back cleanly to vector signage.
      }
    }),
  ]);

  return new GameAssets(textures, bannerTextures, cacheKeys);
}
