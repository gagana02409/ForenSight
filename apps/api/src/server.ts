
import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import prisma from './lib/prisma.js'
import investigationsRouter from './routes/investigations.js'
import evidenceRouter from './routes/evidence.js'
import timelineRouter from './routes/timeline.js'
import autopsyRouter from './routes/autopsy.js'
import reportsRouter from './routes/reports.js'
import aiAssistantRouter from './routes/ai-assistant.js'
const app = express()
const PORT = Number(process.env.PORT) || 4000

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
}))

app.use(express.json({ limit: '1mb' }))


app.get('/api/v1/health', (_req, res) => {
  res.json({
    success: true,
    message: 'ForenSight API is running',
    status: 'healthy',
    timestamp: new Date().toISOString(),
  })
})
app.get('/api/v1/db-check', async (_req, res) => {
  try {
    const investigationCount = await prisma.investigation.count()

    res.json({
      success: true,
      message: 'Database connection successful',
      investigationCount,
    })
  } catch (error) {
    console.error('Database check failed:', error)

    res.status(500).json({
      success: false,
      message: 'Database connection failed',
    })
  }
})
app.use('/api/v1/investigations', investigationsRouter)
app.use('/api/v1/investigations', evidenceRouter)
app.use('/api/v1/investigations', timelineRouter)
app.use('/api/v1/investigations', autopsyRouter)
app.use('/api/v1/investigations', reportsRouter)
app.use('/api/v1/investigations', aiAssistantRouter)
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found',
  })
})

app.listen(PORT, () => {
  console.log(`ForenSight API running at http://localhost:${PORT}`)
  console.log(`Health check: http://localhost:${PORT}/api/v1/health`)
})
