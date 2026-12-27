import { readFileSync } from 'node:fs'

const encodingOf = (bytes: Uint8Array) => {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le'
  return bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8'
}

/** Reads a source file in the encoding that its byte order mark names, UTF-8 without one. */
export const readSourceText = (fileName: string) => {
  try {
    const bytes = readFileSync(fileName)
    return new TextDecoder(encodingOf(bytes)).decode(bytes)
  } catch (error) {
    throw new Error(`could not read file "${fileName}"`, { cause: error })
  }
}
