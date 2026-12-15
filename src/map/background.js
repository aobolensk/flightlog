import { state } from '../state.js'
import borders from '../data/borders.json' with { type: 'json' }
import earthImage from '../../assets/earth.webp'

export const earth = new Image()

const { transform: tf, arcs } = borders

export const world = arcs.map((coords) => {
  let x = 0,
    y = 0
  return coords.map(([dx, dy]) => [
    (x += dx) * tf.scale[0] + tf.translate[0],
    (y += dy) * tf.scale[1] + tf.translate[1],
  ])
})

export function loadBackground() {
  earth.onload = () => {
    state.mainMap?.draw()
    state.detailMap?.draw()
  }

  // A data URL keeps the canvas readable when opened from file://.
  earth.src = earthImage
}
