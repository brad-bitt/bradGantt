import '@testing-library/jest-dom/vitest'

import { afterEach } from 'vitest'
import { useConfirmStore } from '@/lib/confirm/store'
// Une question laissée ouverte par un test ne doit pas s'afficher dans le suivant.
afterEach(() => { useConfirmStore.setState({ demande: null }) })
