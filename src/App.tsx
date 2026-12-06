import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Protegida } from './components/Protegida'
import { Acompanhar } from './pages/Acompanhar'
import { Admin } from './pages/Admin'
import { Callback } from './pages/Callback'
import { EntrarAgora } from './pages/EntrarAgora'
import { Entregador } from './pages/Entregador'
import { Inicio } from './pages/Inicio'
import { NaoEncontrada } from './pages/NaoEncontrada'

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        <Route path="entrar" element={<EntrarAgora />} />
        <Route path="oauth/callback" element={<Callback />} />
        <Route
          path="entregador"
          element={
            <Protegida papeis={['ENTREGADOR']}>
              <Entregador />
            </Protegida>
          }
        />
        <Route
          path="admin"
          element={
            <Protegida papeis={['ADMIN']}>
              <Admin />
            </Protegida>
          }
        />
        <Route
          path="acompanhar/:pedidoId?"
          element={
            <Protegida>
              <Acompanhar />
            </Protegida>
          }
        />
        <Route path="*" element={<NaoEncontrada />} />
      </Route>
    </Routes>
  )
}
