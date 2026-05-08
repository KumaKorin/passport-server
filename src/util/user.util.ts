import { readUser } from '@repo/user.repo'
import { generateHex, structuredReturn } from '@util/common.util'

export const generateUsername = async () => {
    for (let attempt = 0; attempt < 32; attempt++) {
        const hexGenerateResult = generateHex(16)
        if (!hexGenerateResult.status || !hexGenerateResult.data)
            return structuredReturn(false, 500, 'Failed to generate username')

        const userName = `${hexGenerateResult.data}`
        const checkIfExist = await readUser('username', userName)

        if (checkIfExist.status && checkIfExist.data) continue

        return structuredReturn(true, 200, 'Username generated successfully', userName)
    }
    return structuredReturn(false, 500, 'Too many collisions generating username')
}
