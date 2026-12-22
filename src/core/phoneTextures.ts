import * as THREE from 'three';

/**
 * Pictures at half size on phones. All textures together take about 800 MB of memory at full size, more than a phone
 * browser may use before the system closes the page; a phone draws the game at 400 to 800 lines, where the finest
 * level of a 1024 texture is hardly ever reached. Computers keep everything at full size.
 */

/** Data in the shape of a picture (noise, waves, baked light), where every pixel counts. */
const EXACT = /\/(noise|foam|water_n|caustics)\.png|_(lamp|sky)\.webp|\/data\//;
/** Read with the uv of the models as glTF writes them: never turned over on the way in, neither here nor by the graphics card. */
export const AS_STORED = /(^|\/)(blossom|leaves2|art)\./;
/** Unevenness of walls, floors and fabrics in the houses, some thirty pictures: small on a phone, where nobody sees it. */
const FINE = /(^|\/)mat\/\w+_n\.webp/;
/** Pictures up to this size stay as they are. */
const SMALL = 512, SMALL_FINE = 256;

export const onPhone = (): boolean => document.documentElement.classList.contains('mobile');

type Picture = HTMLImageElement | ImageBitmap;
const PLAIN: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeQuality: 'high' };

/** Half of a picture, or the picture itself when it is small, or when the browser cannot do it. */
export async function halved(im: Picture, url: string, flip = false): Promise<Picture> {
  if (!onPhone() || Math.max(im.width, im.height) <= (FINE.test(url) ? SMALL_FINE : SMALL) || EXACT.test(url)) return im;
  try {
    const half = await createImageBitmap(im, { ...PLAIN, resizeWidth: im.width >> 1, resizeHeight: im.height >> 1, imageOrientation: flip ? 'flipY' : 'none' });
    if ('close' in im) im.close();
    return half;
  } catch { return im; }
}

/** Make every loader of the game hand out half size pictures. Call once, before anything is loaded. */
export function halveTextures(): void {
  if (!onPhone() || typeof createImageBitmap === 'undefined') return;
  // models bring their pictures through this one
  const load = THREE.ImageBitmapLoader.prototype.load;
  THREE.ImageBitmapLoader.prototype.load = function (url, onLoad, onProgress, onError) {
    return load.call(this, url, (im) => { void halved(im, url).then((h) => onLoad?.(h as ImageBitmap)); }, onProgress, onError);
  };
  // everything else through this one. The picture is only given to the texture at its final size
  THREE.TextureLoader.prototype.load = function (url, onLoad, onProgress, onError) {
    const t = new THREE.Texture<HTMLImageElement>();
    new THREE.ImageLoader(this.manager).setCrossOrigin(this.crossOrigin).setPath(this.path).load(url, (im) => {
      void halved(im, url, t.flipY && !AS_STORED.test(url)).then((h) => {
        if (h !== im) t.flipY = false;                 // (turned over already: a bitmap cannot be flipped on its way to the graphics card)
        t.image = h as HTMLImageElement; t.needsUpdate = true;
        onLoad?.(t);
      });
    }, onProgress, onError);
    return t;
  };
}
