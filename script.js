const intro = document.getElementById("intro")
const introTitle = document.getElementById("introTitle")
const introSubtitle = document.getElementById("introSubtitle")
const cornerTitle = document.getElementById("cornerTitle")
const stage = document.getElementById("stage")
const hintButton = document.getElementById("hintButton")
const hintPreview = document.getElementById("hintPreview")
const introHint = document.getElementById("introHint")
const finalQuotes = document.getElementById("finalQuotes")

let initialized = false
let puzzleReady = false
let completionTriggered = false

window.addEventListener("load", () => {
  requestAnimationFrame(() => {
    introTitle.classList.remove("intro-hidden")
    introSubtitle.classList.remove("intro-hidden")
    introHint.classList.remove("intro-hidden")
  })
})

intro.addEventListener("click", () => {
  transitionIntroToPuzzle()
})

function transitionIntroToPuzzle() {
  introTitle.classList.add("intro-exit")
  introSubtitle.classList.add("intro-exit")
  introHint.classList.add("intro-exit")

  setTimeout(() => {
    intro.classList.add("hidden")
    cornerTitle.classList.remove("hidden")
    stage.classList.remove("hidden")
    hintButton.classList.remove("hidden")
    initPuzzle()
  }, 900)
}

function showHintPreview() {
  if (completionTriggered) return
  hintPreview.classList.remove("hidden")
}

function hideHintPreview() {
  hintPreview.classList.add("hidden")
}

hintButton.addEventListener("pointerdown", (e) => {
  e.preventDefault()
  showHintPreview()
})

hintButton.addEventListener("pointerup", hideHintPreview)
hintButton.addEventListener("pointerleave", hideHintPreview)
hintButton.addEventListener("pointercancel", hideHintPreview)

const GRID = 5
const SIZE = 140
const MAIN_AXIS_THRESHOLD = 28
const CROSS_AXIS_THRESHOLD = 22
const PAINT_OVERLAP_THRESHOLD = 0.18
const BRUSH_FADE_DELAY = 220

const pieces = []
const groups = new Map()

let nextGroupId = 1
let dragging = null

function getSolvedOrigin() {
  return {
    x: (window.innerWidth - GRID * SIZE) / 2,
    y: (window.innerHeight - GRID * SIZE) / 2
  }
}

function createPiece(row, col) {
  const el = document.createElement("button")
  el.className = "piece preview-visible"
  el.type = "button"

  el.style.backgroundPosition = `-${col * SIZE}px -${row * SIZE}px`

  const origin = getSolvedOrigin()
  const x = origin.x + col * SIZE
  const y = origin.y + row * SIZE

  const piece = {
    id: `${row}-${col}`,
    row,
    col,
    el,
    x,
    y,
    groupId: null,
    brushed: false,
    brushTimeout: null
  }

  el.style.left = `${piece.x}px`
  el.style.top = `${piece.y}px`

  stage.appendChild(el)

  return piece
}

function getRandomPositionAvoidCenter() {
  const padding = 24
  const center = getSolvedOrigin()
  const centerLeft = center.x - 20
  const centerTop = center.y - 20
  const centerRight = center.x + GRID * SIZE + 20
  const centerBottom = center.y + GRID * SIZE + 20

  const maxX = window.innerWidth - SIZE - padding
  const maxY = window.innerHeight - SIZE - padding

  let x = padding
  let y = padding
  let tries = 0
  let ok = false

  while (!ok && tries < 500) {
    x = padding + Math.random() * Math.max(1, maxX - padding)
    y = padding + Math.random() * Math.max(1, maxY - padding)

    const overlapsCenter =
      x + SIZE > centerLeft &&
      x < centerRight &&
      y + SIZE > centerTop &&
      y < centerBottom

    if (!overlapsCenter) ok = true
    tries++
  }

  return { x, y }
}

function createInitialGroups() {
  pieces.forEach(piece => {
    const groupId = String(nextGroupId++)
    piece.groupId = groupId

    groups.set(groupId, {
      id: groupId,
      pieces: new Set([piece])
    })

    updatePieceVisual(piece)
  })
}

function updatePieceVisual(piece) {
  const group = groups.get(piece.groupId)
  const isConnected = group && group.pieces.size > 1

  piece.el.classList.toggle("connected", !!isConnected)
  piece.el.classList.toggle("brushed", !!piece.brushed)
}

function updateGroupVisual(groupId) {
  const group = groups.get(groupId)
  if (!group) return
  group.pieces.forEach(updatePieceVisual)
}

function clearBrushTimeout(piece) {
  if (piece.brushTimeout) {
    clearTimeout(piece.brushTimeout)
    piece.brushTimeout = null
  }
}

function activateBrush(piece) {
  clearBrushTimeout(piece)

  if (!piece.brushed) {
    piece.brushed = true
    updatePieceVisual(piece)
  }
}

function scheduleBrushFade(piece, delay = BRUSH_FADE_DELAY) {
  clearBrushTimeout(piece)

  piece.brushTimeout = setTimeout(() => {
    piece.brushTimeout = null
    piece.brushed = false
    updatePieceVisual(piece)
  }, delay)
}

function clearBrushedPieces(immediate = false) {
  pieces.forEach(piece => {
    if (!piece.brushed && !piece.brushTimeout) return

    if (immediate) {
      clearBrushTimeout(piece)
      piece.brushed = false
      updatePieceVisual(piece)
    } else if (piece.brushed) {
      scheduleBrushFade(piece)
    }
  })
}

function getGroupPieces(groupId) {
  return [...groups.get(groupId).pieces]
}

function bringGroupToFront(groupId) {
  const z = Date.now().toString()
  getGroupPieces(groupId).forEach(piece => {
    piece.el.style.zIndex = z
  })
}

function getGroupBoundsFromPositions(groupStartPositions) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  groupStartPositions.forEach(({ x, y }) => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x + SIZE)
    maxY = Math.max(maxY, y + SIZE)
  })

  return { minX, minY, maxX, maxY }
}

function clampGroupDelta(dx, dy, groupStartPositions) {
  const bounds = getGroupBoundsFromPositions(groupStartPositions)

  const minDx = -bounds.minX
  const maxDx = window.innerWidth - bounds.maxX
  const minDy = -bounds.minY
  const maxDy = window.innerHeight - bounds.maxY

  return {
    dx: clamp(dx, minDx, maxDx),
    dy: clamp(dy, minDy, maxDy)
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function renderPiece(piece) {
  piece.el.style.left = `${piece.x}px`
  piece.el.style.top = `${piece.y}px`
}

function getOverlapArea(a, b) {
  const left = Math.max(a.x, b.x)
  const right = Math.min(a.x + SIZE, b.x + SIZE)
  const top = Math.max(a.y, b.y)
  const bottom = Math.min(a.y + SIZE, b.y + SIZE)

  const width = Math.max(0, right - left)
  const height = Math.max(0, bottom - top)

  return width * height
}

function brushPiecesUnderDraggedGroup(groupId) {
  const draggedPieces = getGroupPieces(groupId)
  const draggedIds = new Set(draggedPieces.map(piece => piece.id))
  const pieceArea = SIZE * SIZE
  const brushedNow = new Set()

  draggedPieces.forEach(draggedPiece => {
    pieces.forEach(targetPiece => {
      if (draggedIds.has(targetPiece.id)) return
      if (targetPiece.groupId === groupId) return

      const overlapArea = getOverlapArea(draggedPiece, targetPiece)
      const overlapRatio = overlapArea / pieceArea

      if (overlapRatio >= PAINT_OVERLAP_THRESHOLD) {
        brushedNow.add(targetPiece.id)
        activateBrush(targetPiece)
      }
    })
  })

  pieces.forEach(piece => {
    if (draggedIds.has(piece.id)) return
    if (!piece.brushed) return
    if (brushedNow.has(piece.id)) return

    scheduleBrushFade(piece)
  })
}

function addDragEvents(piece) {
  piece.el.addEventListener("pointerdown", (e) => {
    if (!puzzleReady || completionTriggered) return

    e.preventDefault()

    const groupPieces = getGroupPieces(piece.groupId)
    bringGroupToFront(piece.groupId)

    dragging = {
      groupId: piece.groupId,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      groupStartPositions: groupPieces.map(p => ({
        piece: p,
        x: p.x,
        y: p.y
      })),
      activePiece: piece
    }

    groupPieces.forEach(p => p.el.classList.add("dragging"))
    piece.el.setPointerCapture(e.pointerId)
  })
}

function onPointerMove(e) {
  if (!dragging || e.pointerId !== dragging.pointerId) return

  const rawDx = e.clientX - dragging.startX
  const rawDy = e.clientY - dragging.startY
  const clamped = clampGroupDelta(rawDx, rawDy, dragging.groupStartPositions)

  dragging.groupStartPositions.forEach(({ piece, x, y }) => {
    piece.x = x + clamped.dx
    piece.y = y + clamped.dy
    renderPiece(piece)
  })

  brushPiecesUnderDraggedGroup(dragging.groupId)
}

function areNeighbors(a, b) {
  const rowDiff = a.row - b.row
  const colDiff = a.col - b.col
  return Math.abs(rowDiff) + Math.abs(colDiff) === 1
}

function getRequiredOffset(a, b) {
  return {
    dx: (a.col - b.col) * SIZE,
    dy: (a.row - b.row) * SIZE
  }
}

function tryMergeDraggedGroup(draggedGroupId) {
  const draggedGroup = groups.get(draggedGroupId)
  if (!draggedGroup) return false

  const draggedPieces = [...draggedGroup.pieces]

  let bestMatch = null
  let bestScore = Infinity

  for (const pieceA of draggedPieces) {
    for (const [otherGroupId, otherGroup] of groups.entries()) {
      if (otherGroupId === draggedGroupId) continue

      for (const pieceB of otherGroup.pieces) {
        if (!areNeighbors(pieceA, pieceB)) continue

        const required = getRequiredOffset(pieceA, pieceB)
        const currentDx = pieceA.x - pieceB.x
        const currentDy = pieceA.y - pieceB.y
        const errorX = currentDx - required.dx
        const errorY = currentDy - required.dy
        const horizontalNeighbor = required.dy === 0
        const mainError = horizontalNeighbor ? Math.abs(errorX) : Math.abs(errorY)
        const crossError = horizontalNeighbor ? Math.abs(errorY) : Math.abs(errorX)

        if (mainError <= MAIN_AXIS_THRESHOLD && crossError <= CROSS_AXIS_THRESHOLD) {
          const score = mainError + crossError

          if (score < bestScore) {
            bestScore = score
            bestMatch = {
              pieceA,
              pieceB,
              otherGroupId,
              shiftX: -errorX,
              shiftY: -errorY
            }
          }
        }
      }
    }
  }

  if (!bestMatch) return false

  shiftGroup(draggedGroupId, bestMatch.shiftX, bestMatch.shiftY)
  mergeGroups(draggedGroupId, bestMatch.otherGroupId)

  return true
}

function shiftGroup(groupId, dx, dy) {
  const group = groups.get(groupId)
  if (!group) return

  const groupStartPositions = [...group.pieces].map(piece => ({
    piece,
    x: piece.x,
    y: piece.y
  }))

  const clamped = clampGroupDelta(dx, dy, groupStartPositions)

  group.pieces.forEach(piece => {
    piece.x += clamped.dx
    piece.y += clamped.dy
    renderPiece(piece)
  })
}

function mergeGroups(groupAId, groupBId) {
  const groupA = groups.get(groupAId)
  const groupB = groups.get(groupBId)

  if (!groupA || !groupB) return

  const mergedId = groupA.pieces.size >= groupB.pieces.size ? groupAId : groupBId
  const absorbedId = mergedId === groupAId ? groupBId : groupAId

  const mergedGroup = groups.get(mergedId)
  const absorbedGroup = groups.get(absorbedId)

  absorbedGroup.pieces.forEach(piece => {
    piece.groupId = mergedId
    mergedGroup.pieces.add(piece)
  })

  groups.delete(absorbedId)
  updateGroupVisual(mergedId)
}

function getCurrentPuzzleBounds() {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  pieces.forEach(piece => {
    minX = Math.min(minX, piece.x)
    minY = Math.min(minY, piece.y)
    maxX = Math.max(maxX, piece.x + SIZE)
    maxY = Math.max(maxY, piece.y + SIZE)
  })

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY
  }
}

function movePuzzleToFinalPosition() {
  const bounds = getCurrentPuzzleBounds()
  const targetX = 70
  const targetY = Math.max(100, (window.innerHeight - bounds.height) / 2)

  const dx = targetX - bounds.minX
  const dy = targetY - bounds.minY

  pieces.forEach(piece => {
    piece.el.classList.add("final-transition")
    piece.x += dx
    piece.y += dy
    renderPiece(piece)
  })
}

function showFinalQuotes() {
  finalQuotes.classList.remove("hidden")
  requestAnimationFrame(() => {
    finalQuotes.classList.add("visible")
  })
}

function showCompletionScene() {
  if (completionTriggered) return
  completionTriggered = true
  puzzleReady = false
  dragging = null

  hintPreview.classList.add("hidden")
  hintButton.classList.add("hidden")
  document.body.classList.add("completed-layout")
  stage.classList.add("completed")

  clearBrushedPieces(true)
  movePuzzleToFinalPosition()

  setTimeout(() => {
    showFinalQuotes()
  }, 700)
}

function checkComplete() {
  if (groups.size !== 1) return
  if (completionTriggered) return
  showCompletionScene()
}

function onPointerUp(e) {
  if (!dragging || e.pointerId !== dragging.pointerId) return

  const active = dragging.activePiece
  const draggedGroupId = dragging.groupId

  getGroupPieces(draggedGroupId).forEach(p => p.el.classList.remove("dragging"))

  try {
    active.el.releasePointerCapture(e.pointerId)
  } catch {}

  let merged = true

  while (merged) {
    merged = tryMergeDraggedGroup(draggedGroupId)
  }

  clearBrushedPieces(false)
  checkComplete()
  dragging = null
}

function scatterPuzzle() {
  pieces.forEach(piece => {
    piece.el.classList.add("scatter-animate")
  })

  requestAnimationFrame(() => {
    pieces.forEach(piece => {
      const pos = getRandomPositionAvoidCenter()
      piece.x = pos.x
      piece.y = pos.y
      piece.el.classList.remove("preview-visible")
      renderPiece(piece)
    })
  })

  setTimeout(() => {
    pieces.forEach(piece => {
      piece.el.classList.remove("scatter-animate")
    })

    createInitialGroups()
    puzzleReady = true
  }, 1000)
}

function initPuzzle() {
  if (initialized) return
  initialized = true

  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      const piece = createPiece(row, col)
      pieces.push(piece)
    }
  }

  pieces.forEach(addDragEvents)

  window.addEventListener("pointermove", onPointerMove)
  window.addEventListener("pointerup", onPointerUp)
  window.addEventListener("pointercancel", onPointerUp)

  setTimeout(() => {
    scatterPuzzle()
  }, 2000)
}