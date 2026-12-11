
"use client";

import { Button } from "@/components/ui/button"
import { Plus } from 'lucide-react'
import { useRouter } from "next/navigation";
import { useState } from "react"
import { toast } from "sonner";
import TemplateSelectingModal from "./template-selecting-model";
import { createPlayground } from "../actions";

const AddNewButton = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const router = useRouter();

  const handleSubmit = async (data:{
    title: string,
    template: "REACT" | "NEXTJS" | "EXPRESS" | "HONO" | "VUE" |"ANGULAR"
    description?: string;
  }) => {


    try {
      const res = await createPlayground(data)
      if (!res?.id) {
        toast.error("Failed to create playground. Please try again.")
        return false
      }
      toast.success("Playground created successfully!");
      setIsModalOpen(false);
      router.push(`/playground/${res.id}`);
      return true
    } catch (e) {
      toast.error("Something went wrong while creating the playground")
      console.error(e)
      return false
    }
  }

  return (
    <>
      <Button size="lg" onClick={() => setIsModalOpen(true)} className="rounded-full shadow-sm">
        <Plus aria-hidden="true" /> New playground
      </Button>
    <TemplateSelectingModal
      isOpen={isModalOpen}
      onClose= {() => setIsModalOpen(false)}
      onSubmit= {handleSubmit}
    />
    </>
  )
}

export default AddNewButton
