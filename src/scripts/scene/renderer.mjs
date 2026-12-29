import { camera, focal, right, up, view } from './camera.mjs';
import { heads, radius, seamMesh } from './emission.mjs';
import {
  compositeVertex, compositeFragment, stoneVertex, stoneFragment, seamVertex, seamFragment,
} from './shaders.mjs';

function program(gl, vertex, fragment) {
  const result = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(result, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(result);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(result);
    gl.deleteProgram(result);
    throw new Error(message);
  }
  gl.useProgram(result);
  const uniform = name => gl.getUniformLocation(result, name);
  for (const [name, vector] of Object.entries({ right, up, view })) {
    gl.uniform3fv(uniform(name), vector);
  }
  gl.uniform1f(uniform('focal'), focal);
  return { result, uniform };
}

// Resolve the antialiased geometry into a mipmapped color texture.
function createTarget(gl, size, own) {
  const resolved = own(gl.createFramebuffer(), gl.deleteFramebuffer);
  gl.bindFramebuffer(gl.FRAMEBUFFER, resolved);
  // The separate highlight attachment keeps the blue pulse out of the warm bloom.
  const colors = [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1];
  for (const [i, attachment] of colors.entries()) {
    const texture = own(gl.createTexture(), gl.deleteTexture);
    gl.activeTexture(gl.TEXTURE2 + i);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, i ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, texture, 0);
  }
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  const target = samples ? own(gl.createFramebuffer(), gl.deleteFramebuffer) : resolved;
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  function attach(attachment, format) {
    const buffer = own(gl.createRenderbuffer(), gl.deleteRenderbuffer);
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, size, size);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer);
  }
  if (samples) colors.forEach(attachment => attach(attachment, gl.RGBA8));
  attach(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT16);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error('Scene framebuffer unavailable');
  }
  return {
    begin() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.drawBuffers(colors);
      gl.enable(gl.DEPTH_TEST);
    },
    emission() {
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    },
    finish() {
      if (samples) {
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolved);
        for (const [i, attachment] of colors.entries()) {
          gl.readBuffer(attachment);
          gl.drawBuffers(i ? [gl.NONE, attachment] : [attachment]);
          gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
  };
}

export function createRenderer(canvas, assets) {
  const gl = canvas.getContext('webgl2', {
    antialias: false, depth: false, alpha: true, powerPreference: 'low-power',
  });
  if (!gl) throw new Error('WebGL 2 unavailable');
  const resources = [];
  const own = (resource, release) => {
    resources.push(() => release.call(gl, resource));
    return resource;
  };
  const dispose = () => {
    gl.useProgram(null);
    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    for (const release of resources.splice(0)) release();
  };

  function buffer(target, data) {
    gl.bindBuffer(target, own(gl.createBuffer(), gl.deleteBuffer));
    gl.bufferData(target, data, gl.STATIC_DRAW);
  }

  function mesh(data, stride, attributes) {
    const vao = own(gl.createVertexArray(), gl.deleteVertexArray);
    gl.bindVertexArray(vao);
    buffer(gl.ARRAY_BUFFER, data);
    attributes.forEach(([size, type, offset, normalized = false], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, type, normalized, stride, offset);
    });
    return vao;
  }

  function texture(unit, image) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, own(gl.createTexture(), gl.deleteTexture));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }

  try {
    const stone = program(gl, stoneVertex, stoneFragment);
    own(stone.result, gl.deleteProgram);
    const plates = mesh(assets.geometry.vertices, 16, [
      [3, gl.SHORT, 0], [3, gl.BYTE, 6, true], [1, gl.UNSIGNED_BYTE, 9], [2, gl.SHORT, 10],
    ]);
    const count = assets.geometry.indices.length;
    buffer(gl.ELEMENT_ARRAY_BUFFER, assets.geometry.indices);
    texture(0, assets.slate);
    texture(1, assets.surface);
    gl.uniform1i(stone.uniform('slate'), 0);
    gl.uniform1i(stone.uniform('surface'), 1);
    gl.uniform3fv(stone.uniform('camera'), camera);
    const key = stone.uniform('key');
    const spill = stone.uniform('heads');

    const seam = program(gl, seamVertex, seamFragment);
    own(seam.result, gl.deleteProgram);
    const tube = seamMesh();
    const path = mesh(tube, 28, [[3, gl.FLOAT, 0], [3, gl.FLOAT, 12], [1, gl.FLOAT, 24]]);
    gl.uniform1i(seam.uniform('slate'), 0);
    const travel = seam.uniform('heads');
    const width = seam.uniform('radius');
    const composite = program(gl, compositeVertex, compositeFragment);
    own(composite.result, gl.deleteProgram);
    gl.uniform1i(composite.uniform('image'), 2);
    gl.uniform1i(composite.uniform('highlights'), 3);
    const target = createTarget(gl, canvas.width, own);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('Scene upload failed');

    function draw(light, time) {
      target.begin();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(stone.result);
      gl.bindVertexArray(plates);
      const pulses = heads(time);
      gl.uniform2fv(spill, pulses);
      gl.uniform3fv(key, light);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      target.emission();
      gl.useProgram(seam.result);
      gl.bindVertexArray(path);
      gl.uniform2fv(travel, pulses);
      gl.uniform1f(width, radius);
      gl.drawArrays(gl.TRIANGLES, 0, tube.length / 7);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1f(width, radius * 5);
      gl.drawArrays(gl.TRIANGLES, 0, tube.length / 7);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      target.finish();
      gl.useProgram(composite.result);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return { draw, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
