import { describe, it, expect, vi } from 'vitest';
import {
  getShadowProps,
  getSurfaceShadowProps,
  WALL_SHADOW_PRESETS,
  SURFACE_DEVICE_TYPES,
} from '../src/furniture.js';
import {
  extractOpaqueWallSegments,
  computeWallBlockerQuads,
  collectFloorShadowCasters,
  createFloorShadowShape,
} from '../src/utils/shadow-pass.js';

describe('architectural directional shadows', () => {
  it('uses positive screen-space offsets aligned to one unified top-left studio light direction (~54°)', () => {
    const desk = getShadowProps(75);
    const plant = getShadowProps(120);
    const rack = getShadowProps(180);
    const surface = getSurfaceShadowProps();
    const extWall = WALL_SHADOW_PRESETS.exterior;

    // All offsets must be strictly positive (down-right) in screen space — never counter-rotated
    for (const s of [desk, plant, rack, surface, extWall]) {
      expect(s.shadowOffsetX).toBeGreaterThan(0);
      expect(s.shadowOffsetY).toBeGreaterThan(0);
      const angleDeg = (Math.atan2(s.shadowOffsetY, s.shadowOffsetX) * 180) / Math.PI;
      expect(angleDeg).toBeGreaterThanOrEqual(50);
      expect(angleDeg).toBeLessThanOrEqual(58);
    }

    // Lush height progression: tall racks project further and deeper than desks
    expect(rack.shadowOffsetX).toBeGreaterThan(plant.shadowOffsetX);
    expect(plant.shadowOffsetX).toBeGreaterThan(desk.shadowOffsetX);
    expect(rack.shadowOffsetY).toBeGreaterThan(desk.shadowOffsetY);
    expect(rack.shadowBlur).toBeGreaterThan(desk.shadowBlur);
    expect(rack.shadowOpacity).toBeGreaterThan(desk.shadowOpacity);
  });

  it('keeps tabletop IT devices classified as surface shadow casters', () => {
    expect(SURFACE_DEVICE_TYPES.has('laptop')).toBe(true);
    expect(SURFACE_DEVICE_TYPES.has('desktop_dual')).toBe(true);
    expect(SURFACE_DEVICE_TYPES.has('conference_phone')).toBe(true);
    expect(SURFACE_DEVICE_TYPES.has('desk_straight')).toBe(false);
    expect(SURFACE_DEVICE_TYPES.has('office_chair')).toBe(false);
    expect(SURFACE_DEVICE_TYPES.has('rack_cabinet')).toBe(false);
  });

  it('extracts only visible opaque (exterior & interior) wall segments, ignoring glass walls', () => {
    const mockWallsLayer = {
      getChildren: () => [
        {
          visible: () => true,
          points: () => [100, 100, 1100, 100, 1100, 740],
          getAttr: () => ({ wallType: 'exterior' }),
        },
        {
          visible: () => true,
          points: () => [580, 100, 580, 620],
          getAttr: () => ({ wallType: 'interior' }),
        },
        {
          visible: () => true,
          points: () => [700, 100, 700, 740],
          getAttr: () => ({ wallType: 'glass' }),
        },
        {
          visible: () => false,
          points: () => [200, 200, 400, 200],
          getAttr: () => ({ wallType: 'interior' }),
        },
      ],
    };

    const segments = extractOpaqueWallSegments(mockWallsLayer, null);
    expect(segments).toHaveLength(3);
    expect(segments.every((s) => s.wallType !== 'glass')).toBe(true);
  });

  it('blocks shadows crossing bottom exterior or right interior walls, while leaving lit-side walls unblocked', () => {
    const rackShadow = getShadowProps(180);
    const walls = [
      // Bottom exterior wall at y = 740
      { x1: 100, y1: 740, x2: 1100, y2: 740, wallType: 'exterior' },
      // Left exterior wall at x = 100
      { x1: 100, y1: 100, x2: 100, y2: 740, wallType: 'exterior' },
      // Interior partition wall at x = 580
      { x1: 580, y1: 100, x2: 580, y2: 620, wallType: 'interior' },
    ];

    // Rack tucked into bottom-left corner (150, 690):
    // - Shadow casts down-right (+20, +28) so bottom wall (y=740) MUST block below y=740
    // - Left wall (x=100) is on the lit side so it MUST NOT block
    const rackBlockers = computeWallBlockerQuads({ x: 150, y: 690 }, 45, rackShadow, walls);
    expect(rackBlockers).toHaveLength(1);
    expect(rackBlockers[0].y1).toBe(740);
    expect(rackBlockers[0].y3).toBeGreaterThan(740); // extruded downward behind the wall

    // Desk immediately left of the interior wall at x = 540, y = 300:
    // - Shadow casts right across x = 580 -> interior wall MUST block to the right (x > 580)
    const deskShadow = getShadowProps(75);
    const leftOfWallBlockers = computeWallBlockerQuads({ x: 540, y: 300 }, 50, deskShadow, walls);
    expect(leftOfWallBlockers).toHaveLength(1);
    expect(leftOfWallBlockers[0].x1).toBe(580);
    expect(leftOfWallBlockers[0].x3).toBeGreaterThan(580);

    // Desk immediately right of the interior wall at x = 630, y = 300:
    // - Shadow casts away from x = 580 -> MUST NOT be blocked
    const rightOfWallBlockers = computeWallBlockerQuads({ x: 630, y: 300 }, 50, deskShadow, walls);
    expect(rightOfWallBlockers).toHaveLength(0);
  });

  it('collects only floor-standing casters and excludes surface devices and labels', () => {
    const fakeImage = { width: 100, height: 60 };
    const mockNode = (attrs, className = 'Image') => ({
      visible: () => true,
      width: () => 100,
      height: () => 60,
      getClassName: () => className,
      image: () => fakeImage,
      fill: () => '#fff',
      getAttr: (k) => attrs[k],
    });

    const mockFurnitureLayer = {
      visible: () => true,
      getChildren: () => [
        {
          visible: () => true,
          name: () => 'furniture',
          getChildren: () => [
            mockNode({ shadowMode: 'floor', shadowHeightCm: 85 }), // chair
            mockNode({ shadowMode: 'floor', shadowHeightCm: 75 }), // desk
            mockNode({ shadowMode: 'surface' }), // laptop
            { visible: () => true, name: () => 'asset-label-group', getChildren: () => [] },
          ],
        },
        {
          visible: () => true,
          name: () => 'furniture',
          getChildren: () => [mockNode({})], // door (no shadowMode)
        },
      ],
    };

    const casters = collectFloorShadowCasters(mockFurnitureLayer, null);
    expect(casters).toHaveLength(2);
    expect(casters[0].shadow.shadowOffsetY).toBeGreaterThan(casters[1].shadow.shadowOffsetY);
  });

  it('bakes world-space floor shadows once across pan/zoom redraws and re-bakes only on geometry change', () => {
    let casterX = 200;
    const mockCtx = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      transform: vi.fn(),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      getImageData: () => ({ data: [255, 0, 0, 255] }),
    };
    const fakeOffscreen = {
      width: 0,
      height: 0,
      getContext: () => mockCtx,
    };

    const origCreate = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'canvas') return fakeOffscreen;
      return origCreate(tag);
    });

    try {
      const mockNode = {
        visible: () => true,
        width: () => 160,
        height: () => 80,
        getClassName: () => 'Rect',
        fill: () => '#ffffff',
        getAttr: (k) => (k === 'shadowMode' ? 'floor' : k === 'shadowHeightCm' ? 75 : null),
        getAbsoluteTransform: () => ({
          getMatrix: () => [1, 0, 0, 1, casterX, 150],
          point: (p) => ({ x: casterX + p.x, y: 150 + p.y }),
        }),
      };
      const mockFurnLayer = { visible: () => true, getChildren: () => [mockNode] };
      const mockZonesLayer = { visible: () => true, getChildren: () => [] };
      const mockWallsLayer = { visible: () => true, getChildren: () => [] };

      const shape = createFloorShadowShape({
        getStage: () => ({}),
        getZonesLayer: () => mockZonesLayer,
        getWallsLayer: () => mockWallsLayer,
        getFurnitureLayer: () => mockFurnLayer,
      });

      mockCtx.clearRect.mockClear();
      const targetDrawImage = vi.fn();
      const targetKonvaCtx = {
        _context: {
          canvas: { width: 1200, height: 800 },
          drawImage: targetDrawImage,
        },
      };

      const sceneFunc = shape.sceneFunc();
      // Frame 1: initial bake + composite blit
      sceneFunc.call(shape, targetKonvaCtx);
      // Frames 2 & 3 (camera zoom/pan — world geometry unchanged): MUST reuse baked canvas!
      sceneFunc.call(shape, targetKonvaCtx);
      sceneFunc.call(shape, targetKonvaCtx);

      expect(mockCtx.clearRect).toHaveBeenCalledTimes(1);
      expect(targetDrawImage).toHaveBeenCalledTimes(3);

      // Frame 4 (furniture moved in world space): MUST re-bake once!
      casterX = 280;
      sceneFunc.call(shape, targetKonvaCtx);
      expect(mockCtx.clearRect).toHaveBeenCalledTimes(2);
      expect(targetDrawImage).toHaveBeenCalledTimes(4);
    } finally {
      createSpy.mockRestore();
    }
  });
});
