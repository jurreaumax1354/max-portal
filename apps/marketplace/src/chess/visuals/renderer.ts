import * as THREE from "three";
import { SoftwareBoard } from "../softwareBoard";

type Renderer = {
  native: boolean;
  domElement: HTMLCanvasElement;
  resize: (width: number, height: number) => void;
  draw: (scene: THREE.Scene, camera: THREE.Camera, motion: object | null, moving: THREE.Object3D[]) => void;
  invalidate: () => void;
  nativeContextRestored: () => boolean;
  dispose: () => void;
};

export function createBoardRenderer(software: boolean): Renderer {
  if (software) {
    const handle = new SoftwareBoard();
    return {
      native: false,
      domElement: handle.domElement,
      resize: (width, height) => handle.setSize(width, height),
      draw: (scene, camera, motion, moving) => handle.render(scene, camera, motion, moving),
      invalidate: () => handle.invalidate(),
      nativeContextRestored: () => false,
      dispose: () => handle.invalidate(),
    };
  }

  const handle = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  handle.outputColorSpace = THREE.SRGBColorSpace;
  handle.shadowMap.enabled = true;
  handle.shadowMap.type = THREE.PCFShadowMap;
  return {
    native: true,
    domElement: handle.domElement,
    resize: (width, height) => {
      handle.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      handle.setSize(width, height, false);
    },
    draw: (scene, camera) => handle.render(scene, camera),
    invalidate: () => {},
    nativeContextRestored: () => !handle.getContext().isContextLost(),
    dispose: () => handle.dispose(),
  };
}
