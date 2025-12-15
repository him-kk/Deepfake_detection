# Test script to check model
import tensorflow as tf
model = tf.keras.models.load_model(r'C:\Users\hp\Desktop\somlhim\models\best_model_phase1 (2).h5')
print(model.summary())
print("Output shape:", model.output_shape)
print("Last layer:", model.layers[-1].get_config())