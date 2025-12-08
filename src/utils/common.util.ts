export const isJSON = (str: string): { success: boolean; data?: any } => {
    try {
        const data = JSON.parse(str)
        return { success: true, data }
    } catch (error) {
        return { success: false }
    }
}
