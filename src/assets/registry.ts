import { Assets, Sprite, Texture } from 'pixi.js';
import { ASSET_IDS, ASSET_MANIFEST, svgToDataUrl, type AssetDefinition, type AssetId } from './manifest';

export class GameAssets {
  private readonly textures: Record<AssetId, Texture>;
  private readonly cacheKeys: string[];

  constructor(textures: Record<AssetId, Texture>, cacheKeys: string[]) {
    this.textures = textures;
    this.cacheKeys = cacheKeys;
  }

  getTexture(id: AssetId): Texture {
    return this.textures[id];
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

  async destroy(): Promise<void> {
    await Promise.all(this.cacheKeys.map((key) => Assets.unload(key)));
  }
}

export async function loadGameAssets(): Promise<GameAssets> {
  const textures = {} as Record<AssetId, Texture>;
  const cacheKeys: string[] = [];

  await Promise.all(
    ASSET_IDS.map(async (id) => {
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
  );

  return new GameAssets(textures, cacheKeys);
}
