import { createContext } from 'react'

// The context object is in its own file so that AuthContext.jsx exports only components (lint rule)
export const AuthContext = createContext(null)
