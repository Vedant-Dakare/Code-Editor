"use client"

import React from 'react'
import Image from 'next/image'
import SignInFormClient from '@/modules/auth/compontents/sign-in-form.client'

function Page() {
  return (
    <>
      <Image src={"/login.svg"} alt='Login-Image'  height={300} width={300} className='margin-6 object-cover'/>

      <SignInFormClient />
    </>
  )
}

export default Page