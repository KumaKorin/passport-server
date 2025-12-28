import { mainRouter } from '@plugin/main.router'
import { appConfig, verifyCriticalConfigs } from '@util/getConfig.util'
import Fastify from 'fastify'
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod'

verifyCriticalConfigs()

const app = Fastify({ logger: appConfig('DEBUG', 'boolean', false) as boolean })

// 设置 Zod 作为验证和序列化工具
app.setValidatorCompiler(validatorCompiler)
app.setSerializerCompiler(serializerCompiler)

app.register(mainRouter)
app.listen({ port: appConfig('PORT', 'number', 3000) as number, host: '0.0.0.0' })
