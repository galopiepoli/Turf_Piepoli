package main

/*
#include <jni.h>

static inline const char *javaPath(JNIEnv *env, jstring path) {
	return (*env)->GetStringUTFChars(env, path, NULL);
}
static inline void releasePath(JNIEnv *env, jstring path, const char *buf) {
	(*env)->ReleaseStringUTFChars(env, path, buf);
}
static inline jbyteArray javaBytes(JNIEnv *env, const jbyte *data, jsize length) {
	jbyteArray arr = (*env)->NewByteArray(env, length);
	if (arr != NULL) {
		(*env)->SetByteArrayRegion(env, arr, 0, length, data);
	}
	return arr;
}
*/
import "C"

import (
	"encoding/json"
	"log"
	"sync"
	"unsafe"
)

var native struct {
	sync.Mutex
	store store
}

//export Java_ar_turfpiepoli_MainActivity_initialize
func Java_ar_turfpiepoli_MainActivity_initialize(env *C.JNIEnv, _ C.jclass, dir C.jstring) C.jboolean {
	native.Lock()
	defer native.Unlock()
	if native.store.db != nil {
		return C.JNI_TRUE
	}
	buf := C.javaPath(env, dir)
	if buf == nil {
		return C.JNI_FALSE
	}
	path := C.GoString(buf)
	C.releasePath(env, dir, buf)
	s, err := openStore(path)
	if err != nil {
		log.Print(err)
		return C.JNI_FALSE
	}
	native.store = s
	go s.schedule()
	return C.JNI_TRUE
}

//export Java_ar_turfpiepoli_MainActivity_snapshot
func Java_ar_turfpiepoli_MainActivity_snapshot(env *C.JNIEnv, _ C.jclass) C.jbyteArray {
	native.Lock()
	s := native.store
	native.Unlock()
	if s.db == nil {
		return 0
	}
	p, err := s.snapshot()
	if err != nil {
		log.Print(err)
		return 0
	}
	b, err := json.Marshal(p)
	if err != nil || len(b) == 0 || len(b) > 1<<30 {
		return 0
	}
	return C.javaBytes(env, (*C.jbyte)(unsafe.Pointer(&b[0])), C.jsize(len(b)))
}

func main() {}
