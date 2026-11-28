import { z } from 'zod'
import { subjects } from '../src/domain.js'

const word = (max) => z.string().trim().min(1).max(max)
export const subjectId = z.enum(subjects.map(({ id }) => id))
export const credentials = z.object({
  visionKey: z.string().trim().max(512).optional(),
  textKey: z.string().trim().max(512).optional(),
  accessCode: z.string().trim().max(256).optional(),
  visionModel: z.string().trim().max(150).optional(),
  textModel: z.string().trim().max(150).optional(),
  visionFormat: z.enum(['inline', 'image_url']).optional()
}).default({})

export const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('ocr'), image: z.string().max(1750000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/) }),
  z.object({ action: z.literal('classify'), name: word(300), text: word(22000) }),
  z.object({ action: z.literal('digest'), subject: subjectId, focus: z.array(word(110)).max(30), text: word(22000) }),
  z.object({
    action: z.literal('generate'), subject: subjectId, focus: z.array(word(110)).max(30),
    text: word(64000), kind: z.enum(['summary', 'slides', 'quiz']), count: z.union([z.literal(5), z.literal(10), z.literal(15)])
  })
])

export const classification = z.object({
  subject: subjectId, title: word(100), topics: z.array(word(100)).min(1).max(8),
  review: z.boolean(), reason: z.string().trim().max(220)
})
const block = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: word(950) }),
  z.object({ type: z.literal('point'), text: word(850) }),
  z.object({ type: z.literal('definition'), term: word(120), text: word(850) }),
  z.object({ type: z.literal('formula'), tex: word(650), text: z.string().trim().max(500) }),
  z.object({ type: z.literal('code'), language: z.string().trim().max(30), code: z.string().max(1500).refine(value => value.trim()) })
])
const section = z.object({ title: word(95), blocks: z.array(block).min(1).max(12) })
const question = z.object({
  type: z.enum(['multiple', 'boolean']), prompt: word(300), options: z.array(word(145)).min(2).max(4),
  answer: z.number().int().min(0).max(3), explanation: word(550), topic: word(100)
}).refine(item => {
  if (item.answer >= item.options.length || new Set(item.options.map(value => value.toLowerCase())).size !== item.options.length) return false
  return item.type === 'multiple' ? item.options.length === 4 : item.options.join('|') === 'Vero|Falso'
})

export const outputs = {
  summary: z.object({
    title: word(125), intro: word(500),
    sections: z.array(section.extend({ subsections: z.array(section).max(4).default([]) })).min(1).max(9)
  }),
  slides: z.object({
    title: word(125), slides: z.array(z.object({
      title: word(80), points: z.array(word(145)).min(1).max(4), takeaway: word(160)
    })).min(2).max(12)
  }),
  quiz: z.object({ title: word(125), questions: z.array(question).min(5).max(15) })
}
