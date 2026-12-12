import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Gỡ DOM đã render sau mỗi test để các test không ảnh hưởng nhau
afterEach(() => cleanup())
